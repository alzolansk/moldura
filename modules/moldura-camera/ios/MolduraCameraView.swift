import AVFoundation
import CoreImage
import CoreMotion
@preconcurrency import ExpoModulesCore
import Photos
import UIKit
import Vision

/// Visor da câmera traseira. Lê a cena com o Vision em baixa frequência e manda o resultado
/// para o JavaScript pelo evento `onScene`. O motor de enquadramento fica todo em TypeScript.
final class MolduraCameraView: ExpoView, AVCaptureVideoDataOutputSampleBufferDelegate {
  let onScene = EventDispatcher()
  let onReady = EventDispatcher()
  let onCameraError = EventDispatcher()
  /// O iOS voltou o foco e a exposição para o centro (a cena mudou depois de um toque sem trava).
  let onFocusReset = EventDispatcher()

  private static let heatSize = 34

  private let session = AVCaptureSession()
  private let sessionQueue = DispatchQueue(label: "moldura.camera.session")
  private let analysisQueue = DispatchQueue(label: "moldura.camera.analysis", qos: .userInitiated)
  private let videoOutput = AVCaptureVideoDataOutput()
  private let photoOutput = AVCapturePhotoOutput()
  private let previewLayer = AVCaptureVideoPreviewLayer()
  private let motion = CMMotionManager()

  // Só no sessionQueue.
  private var configured = false
  private var device: AVCaptureDevice?
  /// Fator de zoom do dispositivo que corresponde ao "1x" do app Câmera (a lente grande-angular).
  private var wideFactor: CGFloat = 1
  /// Zoom pedido pelo JS antes da câmera ficar pronta.
  private var pendingZoom: CGFloat?
  /// Flash da próxima foto: "off", "on" ou "auto".
  private var flashMode: AVCaptureDevice.FlashMode = .off
  /// false pede ao iOS para não tocar o som do obturador (iOS 18+, onde a lei permite).
  private var shutterSound = true
  /// Observador do aviso de mudança da cena depois de um toque de foco.
  private var subjectObserver: NSObjectProtocol?

  // Só na main thread.
  private var wantsRunning = true
  private var inWindow = false
  private var inForeground = true

  // Só no analysisQueue.
  private var minInterval: CFTimeInterval = 1.0 / 8.0
  private var lastAnalysis: CFTimeInterval = 0
  private var analysisCount = 0
  // Resultados que não rodam em toda análise ficam guardados e vão em todas.
  private var cachedPeople: [[Double]] = []
  private var cachedAnimals: [[Double]] = []
  private var cachedBright: [Double] = []
  /// Mesmo dispositivo da sessão, só para ler ISO, velocidade e compensação.
  private var exposureDevice: AVCaptureDevice?
  private let ciContext = CIContext(options: [.workingColorSpace: NSNull()])

  private var captureDelegates: [Int64: PhotoCaptureDelegate] = [:]
  private let delegatesLock = NSLock()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .black
    clipsToBounds = true
    previewLayer.session = session
    previewLayer.videoGravity = .resizeAspectFill
    layer.addSublayer(previewLayer)
    motion.deviceMotionUpdateInterval = 1.0 / 30.0

    NotificationCenter.default.addObserver(
      self, selector: #selector(appDidEnterBackground),
      name: UIApplication.didEnterBackgroundNotification, object: nil)
    NotificationCenter.default.addObserver(
      self, selector: #selector(appWillEnterForeground),
      name: UIApplication.willEnterForegroundNotification, object: nil)
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
    if let subjectObserver { NotificationCenter.default.removeObserver(subjectObserver) }
    motion.stopDeviceMotionUpdates()
    let session = self.session
    sessionQueue.async {
      if session.isRunning { session.stopRunning() }
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    previewLayer.frame = bounds
    CATransaction.commit()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    inWindow = window != nil
    updateRunning()
  }

  // MARK: - Controle vindo do JS

  func setActive(_ active: Bool) {
    wantsRunning = active
    updateRunning()
  }

  func setAnalysisRate(_ hz: Double) {
    let clamped = max(1.0, min(30.0, hz))
    analysisQueue.async { [weak self] in
      self?.minInterval = 1.0 / clamped
    }
  }

  @objc private func appDidEnterBackground() {
    inForeground = false
    updateRunning()
  }

  @objc private func appWillEnterForeground() {
    inForeground = true
    updateRunning()
  }

  private func updateRunning() {
    let shouldRun = wantsRunning && inWindow && inForeground
    if shouldRun {
      if motion.isDeviceMotionAvailable && !motion.isDeviceMotionActive {
        motion.startDeviceMotionUpdates()
      }
    } else {
      motion.stopDeviceMotionUpdates()
    }
    sessionQueue.async { [weak self] in
      guard let self else { return }
      if shouldRun {
        self.configureIfNeeded()
        if self.configured && !self.session.isRunning {
          self.session.startRunning()
          let readyInfo = self.readyInfo()
          DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.setPortrait(self.previewLayer.connection)
            self.onReady(readyInfo)
          }
        }
      } else if self.session.isRunning {
        self.session.stopRunning()
      }
    }
  }

  // MARK: - Sessão

  private func configureIfNeeded() {
    if configured { return }
    guard AVCaptureDevice.authorizationStatus(for: .video) == .authorized else {
      emitError("Sem permissão de câmera")
      return
    }
    // Câmera virtual com todas as lentes traseiras: o iOS troca a lente física conforme o zoom,
    // como no app Câmera. Em aparelhos com uma lente só, cai na grande-angular.
    let device =
      AVCaptureDevice.default(.builtInTripleCamera, for: .video, position: .back)
      ?? AVCaptureDevice.default(.builtInDualWideCamera, for: .video, position: .back)
      ?? AVCaptureDevice.default(.builtInDualCamera, for: .video, position: .back)
      ?? AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
    guard let device else {
      emitError("Câmera traseira indisponível")
      return
    }
    let input: AVCaptureDeviceInput
    do {
      input = try AVCaptureDeviceInput(device: device)
    } catch {
      emitError("Não foi possível abrir a câmera: \(error.localizedDescription)")
      return
    }

    session.beginConfiguration()
    session.sessionPreset = .photo
    guard session.canAddInput(input) else {
      session.commitConfiguration()
      emitError("Não foi possível usar a câmera traseira")
      return
    }
    session.addInput(input)

    if session.canAddOutput(photoOutput) {
      session.addOutput(photoOutput)
    }

    videoOutput.alwaysDiscardsLateVideoFrames = true
    videoOutput.setSampleBufferDelegate(self, queue: analysisQueue)
    if session.canAddOutput(videoOutput) {
      session.addOutput(videoOutput)
    }
    setPortrait(videoOutput.connection(with: .video))
    setPortrait(photoOutput.connection(with: .video))
    session.commitConfiguration()

    photoOutput.maxPhotoQualityPrioritization = .quality
    // Maior resolução até 24 MP (o padrão do app Câmera). 48 MP deixaria a captura lenta e pesada.
    let dims = device.activeFormat.supportedMaxPhotoDimensions
    let capped = dims.filter { Int($0.width) * Int($0.height) <= 25_000_000 }
    let pixels: (CMVideoDimensions) -> Int = { Int($0.width) * Int($0.height) }
    if let best = capped.max(by: { pixels($0) < pixels($1) }) ?? dims.min(by: { pixels($0) < pixels($1) }) {
      photoOutput.maxPhotoDimensions = best
    }

    self.device = device
    analysisQueue.async { [weak self] in
      self?.exposureDevice = device
    }
    subjectObserver = NotificationCenter.default.addObserver(
      forName: AVCaptureDevice.subjectAreaDidChangeNotification, object: device, queue: nil
    ) { [weak self] _ in
      self?.subjectAreaChanged()
    }
    let hasUltraWide = device.constituentDevices.contains { $0.deviceType == .builtInUltraWideCamera }
    if hasUltraWide, let first = device.virtualDeviceSwitchOverVideoZoomFactors.first {
      wideFactor = CGFloat(truncating: first)
    } else {
      wideFactor = 1
    }

    do {
      try device.lockForConfiguration()
      if device.isFocusModeSupported(.continuousAutoFocus) {
        device.focusMode = .continuousAutoFocus
      }
      if device.isExposureModeSupported(.continuousAutoExposure) {
        device.exposureMode = .continuousAutoExposure
      }
      // Abre em 1x, como o app Câmera.
      device.videoZoomFactor = clampZoom(pendingZoom ?? wideFactor, device)
      pendingZoom = nil
      device.unlockForConfiguration()
    } catch {
      // Segue com o foco padrão.
    }

    configured = true
  }

  // MARK: - Foco, exposição, flash e som

  /// O que o JS precisa saber quando a câmera abre: atalhos de zoom, flash, faixa da exposição e som.
  private func readyInfo() -> [String: Any] {
    var info = zoomInfo()
    guard let device else { return info }
    info["hasFlash"] = device.hasFlash && photoOutput.supportedFlashModes.contains(.on)
    info["minExposureBias"] = Double(device.minExposureTargetBias)
    info["maxExposureBias"] = Double(device.maxExposureTargetBias)
    var canMute = false
    if #available(iOS 18.0, *) {
      canMute = photoOutput.isShutterSoundSuppressionSupported
    }
    info["canMuteShutter"] = canMute
    return info
  }

  /// Foco e exposição no ponto tocado (x, y de 0 a 1 no visor, origem em cima à esquerda).
  /// Com lock, foca e mede uma vez e trava (TRAVA AE/AF). Sem lock, segue contínuo naquele ponto
  /// até a cena mudar, e aí volta para o centro.
  func focus(x: Double, y: Double, lock: Bool) {
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      let size = self.bounds.size
      guard size.width > 0, size.height > 0 else { return }
      let layerPoint = CGPoint(
        x: CGFloat(max(0, min(1, x))) * size.width,
        y: CGFloat(max(0, min(1, y))) * size.height
      )
      let point = self.previewLayer.captureDevicePointConverted(fromLayerPoint: layerPoint)
      self.sessionQueue.async { [weak self] in
        guard let self, self.configured, let device = self.device else { return }
        self.applyFocus(device, point: point, lock: lock, monitor: !lock)
      }
    }
  }

  /// Só no sessionQueue.
  private func applyFocus(_ device: AVCaptureDevice, point: CGPoint, lock: Bool, monitor: Bool) {
    do {
      try device.lockForConfiguration()
      let focusMode: AVCaptureDevice.FocusMode = lock ? .autoFocus : .continuousAutoFocus
      if device.isFocusPointOfInterestSupported {
        device.focusPointOfInterest = point
      }
      if device.isFocusModeSupported(focusMode) {
        device.focusMode = focusMode
      }
      let exposureMode: AVCaptureDevice.ExposureMode = lock ? .autoExpose : .continuousAutoExposure
      if device.isExposurePointOfInterestSupported {
        device.exposurePointOfInterest = point
      }
      if device.isExposureModeSupported(exposureMode) {
        device.exposureMode = exposureMode
      }
      device.isSubjectAreaChangeMonitoringEnabled = monitor
      device.unlockForConfiguration()
    } catch {
      // Mantém o foco atual.
    }
  }

  /// A cena mudou depois de um toque sem trava: volta ao centro, contínuo, sem compensação.
  private func subjectAreaChanged() {
    sessionQueue.async { [weak self] in
      guard let self, self.configured, let device = self.device else { return }
      self.applyFocus(device, point: CGPoint(x: 0.5, y: 0.5), lock: false, monitor: false)
      do {
        try device.lockForConfiguration()
        device.setExposureTargetBias(0, completionHandler: nil)
        device.unlockForConfiguration()
      } catch {
        // Mantém a compensação.
      }
      DispatchQueue.main.async { [weak self] in
        self?.onFocusReset()
      }
    }
  }

  /// Compensação da exposição em EV, dentro da faixa do aparelho.
  func setExposureBias(_ ev: Double?) {
    let value = Float(ev ?? 0)
    sessionQueue.async { [weak self] in
      guard let self, self.configured, let device = self.device else { return }
      let clamped = max(device.minExposureTargetBias, min(device.maxExposureTargetBias, value))
      do {
        try device.lockForConfiguration()
        device.setExposureTargetBias(clamped, completionHandler: nil)
        device.unlockForConfiguration()
      } catch {
        // Mantém a compensação.
      }
    }
  }

  func setFlashMode(_ mode: String?) {
    let value: AVCaptureDevice.FlashMode
    switch mode {
    case "on": value = .on
    case "auto": value = .auto
    default: value = .off
    }
    sessionQueue.async { [weak self] in
      self?.flashMode = value
    }
  }

  func setShutterSound(_ on: Bool?) {
    let value = on ?? true
    sessionQueue.async { [weak self] in
      self?.shutterSound = value
    }
  }

  // MARK: - Zoom

  /// Atalhos de zoom do aparelho: uma parada por lente física e, nos sensores de 48 MP,
  /// o 2x de resolução nativa. Nada de zoom digital comum.
  private func zoomInfo() -> [String: Any] {
    guard let device else { return ["zoomOptions": [] as [[String: Double]], "zoom": 1.0] }
    var factors: [CGFloat] = [device.minAvailableVideoZoomFactor]
    factors += device.virtualDeviceSwitchOverVideoZoomFactors.map { CGFloat(truncating: $0) }

    for s in device.activeFormat.secondaryNativeResolutionZoomFactors {
      // O fator pode vir relativo à grande-angular ou à câmera virtual.
      let v = s < wideFactor * 1.5 ? s * wideFactor : s
      factors.append(v)
    }

    var unique: [CGFloat] = []
    for f in factors.sorted() where f >= device.minAvailableVideoZoomFactor && f <= device.maxAvailableVideoZoomFactor {
      if let last = unique.last, abs(f - last) / last < 0.05 { continue }
      unique.append(f)
    }

    let multiplier = displayMultiplier(device)
    let options: [[String: Double]] = unique.map {
      ["factor": Double($0), "display": (Double($0) * multiplier * 10).rounded() / 10]
    }
    return [
      "zoomOptions": options,
      "zoom": Double(device.videoZoomFactor),
      "minZoom": Double(device.minAvailableVideoZoomFactor),
      "maxZoom": Double(device.maxAvailableVideoZoomFactor),
      "displayMultiplier": multiplier
    ]
  }

  private func displayMultiplier(_ device: AVCaptureDevice) -> Double {
    if #available(iOS 18.0, *) {
      return Double(device.displayVideoZoomFactorMultiplier)
    }
    return 1.0 / Double(wideFactor)
  }

  private func clampZoom(_ factor: CGFloat, _ device: AVCaptureDevice) -> CGFloat {
    return max(device.minAvailableVideoZoomFactor, min(device.maxAvailableVideoZoomFactor, factor))
  }

  func setZoom(_ factor: Double?) {
    guard let factor else { return }
    sessionQueue.async { [weak self] in
      guard let self else { return }
      guard self.configured, let device = self.device else {
        self.pendingZoom = CGFloat(factor)
        return
      }
      do {
        try device.lockForConfiguration()
        device.ramp(toVideoZoomFactor: self.clampZoom(CGFloat(factor), device), withRate: 8)
        device.unlockForConfiguration()
      } catch {
        // Mantém o zoom atual.
      }
    }
  }

  private func setPortrait(_ connection: AVCaptureConnection?) {
    setRotation(connection, 90)
  }

  /// 90 = em pé, 0 = deitado com o topo à esquerda, 180 = deitado com o topo à direita.
  private func setRotation(_ connection: AVCaptureConnection?, _ angle: Double) {
    guard let connection else { return }
    let a = [0.0, 90.0, 180.0, 270.0].min(by: { abs($0 - angle) < abs($1 - angle) }) ?? 90
    if #available(iOS 17.0, *) {
      if connection.isVideoRotationAngleSupported(CGFloat(a)) {
        connection.videoRotationAngle = CGFloat(a)
      }
    } else if connection.isVideoOrientationSupported {
      switch a {
      case 0: connection.videoOrientation = .landscapeRight
      case 180: connection.videoOrientation = .landscapeLeft
      case 270: connection.videoOrientation = .portraitUpsideDown
      default: connection.videoOrientation = .portrait
      }
    }
  }

  private func emitError(_ message: String) {
    DispatchQueue.main.async { [weak self] in
      self?.onCameraError(["message": message])
    }
  }

  // MARK: - Análise da cena

  func captureOutput(
    _ output: AVCaptureOutput,
    didOutput sampleBuffer: CMSampleBuffer,
    from connection: AVCaptureConnection
  ) {
    let now = CACurrentMediaTime()
    guard now - lastAnalysis >= minInterval else { return }
    lastAnalysis = now
    guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }

    let width = CVPixelBufferGetWidth(pixelBuffer)
    let height = CVPixelBufferGetHeight(pixelBuffer)

    let saliency = VNGenerateAttentionBasedSaliencyImageRequest()
    let horizon = VNDetectHorizonRequest()
    let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .up, options: [:])
    do {
      try handler.perform([saliency, horizon])
    } catch {
      return
    }

    var heat: [Double] = []
    var boxes: [[Double]] = []
    if let observation = saliency.results?.first {
      heat = Self.downsample(observation.pixelBuffer, to: Self.heatSize)
      for object in observation.salientObjects ?? [] {
        let b = object.boundingBox
        // Vision usa origem embaixo à esquerda. O JS usa em cima à esquerda.
        boxes.append([Double(b.minX), Double(1 - b.maxY), Double(b.width), Double(b.height)])
      }
    }

    analysisCount += 1

    // A cada 2 análises: onde estão pessoas e animais (eles mandam no assunto principal).
    if analysisCount % 2 == 0 {
      let humans = VNDetectHumanRectanglesRequest()
      humans.upperBodyOnly = false
      let animals = VNRecognizeAnimalsRequest()
      if (try? handler.perform([humans, animals])) != nil {
        cachedPeople = (humans.results ?? []).filter { $0.confidence > 0.5 }.map { Self.topLeft($0.boundingBox) }
        cachedAnimals = (animals.results ?? []).filter { $0.confidence > 0.5 }.map { Self.topLeft($0.boundingBox) }
      }
    }

    // A cada 4 análises: o que é o assunto (classificação no aparelho), como está a luz e onde ela estoura.
    var labels: [[String: Any]] = []
    var light: [String: Double]?
    if analysisCount % 4 == 1 {
      let classify = VNClassifyImageRequest()
      if let objects = saliency.results?.first?.salientObjects, !objects.isEmpty {
        var roi = objects[0].boundingBox
        for o in objects.dropFirst() { roi = roi.union(o.boundingBox) }
        if roi.width * roi.height < 0.85 {
          classify.regionOfInterest = roi.insetBy(dx: -0.05, dy: -0.05).intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
        }
      }
      if (try? handler.perform([classify])) != nil {
        for c in (classify.results ?? []).prefix(8) where c.confidence > 0.05 {
          labels.append(["id": c.identifier, "confidence": Double(c.confidence)])
        }
      }
      light = averageLight(pixelBuffer)
      if let grid = brightGrid(pixelBuffer) { cachedBright = grid }
    }

    var payload: [String: Any] = [
      "heat": heat,
      "heatSize": Self.heatSize,
      "boxes": boxes,
      "width": width,
      "height": height,
      "t": now * 1000
    ]
    if !labels.isEmpty { payload["labels"] = labels }
    payload["people"] = cachedPeople
    payload["animals"] = cachedAnimals
    if !cachedBright.isEmpty { payload["bright"] = cachedBright }
    if let r = motion.deviceMotion?.rotationRate {
      payload["rot"] = (r.x * r.x + r.y * r.y + r.z * r.z).squareRoot()
    }
    if let light { payload["light"] = light }
    if let d = exposureDevice {
      let seconds = CMTimeGetSeconds(d.exposureDuration)
      if seconds.isFinite && seconds > 0 {
        payload["exposure"] = [
          "iso": Double(d.iso),
          "duration": seconds,
          "bias": Double(d.exposureTargetBias)
        ]
      }
    }
    if let h = horizon.results?.first {
      payload["horizon"] = Double(h.angle) * 180.0 / Double.pi
    }
    if let g = motion.deviceMotion?.gravity {
      payload["roll"] = atan2(g.x, -g.y) * 180.0 / Double.pi
      payload["gz"] = g.z
    }

    DispatchQueue.main.async { [weak self] in
      self?.onScene(payload)
    }
  }

  /// Caixa do Vision (origem embaixo à esquerda) para [x, y, w, h] com origem em cima à esquerda.
  private static func topLeft(_ b: CGRect) -> [Double] {
    return [Double(b.minX), Double(1 - b.maxY), Double(b.width), Double(b.height)]
  }

  /// Brilho (maior canal, 0..1) de cada célula de uma grade heatSize x heatSize, pelo ponto mais claro.
  /// Um neon fino ou o sol pequeno ainda aparecem, porque a dilatação espalha o brilho antes de reduzir.
  private func brightGrid(_ buffer: CVPixelBuffer) -> [Double]? {
    let size = Self.heatSize
    let fine = size * 4
    let image = CIImage(cvPixelBuffer: buffer)
    let e = image.extent
    guard e.width > 0, e.height > 0 else { return nil }
    let mid = image
      .transformed(by: CGAffineTransform(scaleX: CGFloat(fine * 4) / e.width, y: CGFloat(fine * 4) / e.height))
      .applyingFilter("CIMorphologyMaximum", parameters: ["inputRadius": 3])
      .transformed(by: CGAffineTransform(scaleX: 0.25, y: 0.25))
    let rect = CGRect(x: 0, y: 0, width: fine, height: fine)
    guard let cg = ciContext.createCGImage(mid, from: rect) else { return nil }
    var px = [UInt8](repeating: 0, count: fine * fine * 4)
    let drawn: Bool = px.withUnsafeMutableBytes { raw in
      guard let ctx = CGContext(
        data: raw.baseAddress, width: fine, height: fine, bitsPerComponent: 8, bytesPerRow: fine * 4,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
      ) else { return false }
      ctx.draw(cg, in: rect)
      return true
    }
    guard drawn else { return nil }
    var grid = [Double](repeating: 0, count: size * size)
    for y in 0..<fine {
      for x in 0..<fine {
        let i = (y * fine + x) * 4
        let v = Double(max(px[i], px[i + 1], px[i + 2])) / 255
        let k = (y / 4) * size + (x / 4)
        if v > grid[k] { grid[k] = v }
      }
    }
    return grid
  }

  /// Luminância média (0..1) e "calor" (vermelho menos azul) da cena.
  private func averageLight(_ buffer: CVPixelBuffer) -> [String: Double]? {
    let image = CIImage(cvPixelBuffer: buffer)
    guard let filter = CIFilter(name: "CIAreaAverage", parameters: [
      kCIInputImageKey: image,
      kCIInputExtentKey: CIVector(cgRect: image.extent)
    ]), let output = filter.outputImage else { return nil }
    var px = [UInt8](repeating: 0, count: 4)
    ciContext.render(
      output, toBitmap: &px, rowBytes: 4,
      bounds: CGRect(x: 0, y: 0, width: 1, height: 1),
      format: .RGBA8, colorSpace: nil)
    let r = Double(px[0]) / 255, g = Double(px[1]) / 255, b = Double(px[2]) / 255
    return ["lum": 0.299 * r + 0.587 * g + 0.114 * b, "warmth": r - b]
  }

  private static func downsample(_ buffer: CVPixelBuffer, to size: Int) -> [Double] {
    guard CVPixelBufferGetPixelFormatType(buffer) == kCVPixelFormatType_OneComponent32Float else {
      return []
    }
    CVPixelBufferLockBaseAddress(buffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
    guard let base = CVPixelBufferGetBaseAddress(buffer) else { return [] }

    let w = CVPixelBufferGetWidth(buffer)
    let h = CVPixelBufferGetHeight(buffer)
    let rowBytes = CVPixelBufferGetBytesPerRow(buffer)
    var sums = [Double](repeating: 0, count: size * size)
    var counts = [Int](repeating: 0, count: size * size)

    for y in 0..<h {
      let row = base.advanced(by: y * rowBytes).assumingMemoryBound(to: Float32.self)
      let oy = min(size - 1, y * size / h)
      for x in 0..<w {
        let ox = min(size - 1, x * size / w)
        sums[oy * size + ox] += Double(row[x])
        counts[oy * size + ox] += 1
      }
    }
    for i in 0..<sums.count where counts[i] > 0 {
      sums[i] /= Double(counts[i])
    }
    return sums
  }

  // MARK: - Captura

  func capture(crop: [Double]?, saveCrop: Bool, review: Bool, rotation: Double, promise: Promise) {
    sessionQueue.async { [weak self] in
      guard let self else {
        promise.reject("E_GONE", "A câmera foi fechada")
        return
      }
      guard self.configured, self.session.isRunning else {
        promise.reject("E_NOT_RUNNING", "A câmera não está pronta")
        return
      }

      let settings: AVCapturePhotoSettings
      if self.photoOutput.availablePhotoCodecTypes.contains(.hevc) {
        settings = AVCapturePhotoSettings(format: [AVVideoCodecKey: AVVideoCodecType.hevc])
      } else {
        settings = AVCapturePhotoSettings()
      }
      settings.maxPhotoDimensions = self.photoOutput.maxPhotoDimensions
      settings.photoQualityPrioritization = .balanced
      if self.photoOutput.supportedFlashModes.contains(self.flashMode) {
        settings.flashMode = self.flashMode
      }
      if #available(iOS 18.0, *) {
        if !self.shutterSound && self.photoOutput.isShutterSoundSuppressionSupported {
          settings.isShutterSoundSuppressionEnabled = true
        }
      }
      self.setRotation(self.photoOutput.connection(with: .video), rotation)

      let id = settings.uniqueID
      let delegate = PhotoCaptureDelegate { [weak self] data, error in
        self?.removeDelegate(id)
        guard let data else {
          promise.reject("E_CAPTURE", error?.localizedDescription ?? "Falha na captura")
          return
        }
        DispatchQueue.global(qos: .userInitiated).async {
          if review {
            Self.keepForReview(data: data, promise: promise)
          } else {
            Self.save(data: data, crop: crop, saveCrop: saveCrop, promise: promise)
          }
        }
      }
      self.storeDelegate(id, delegate)
      self.photoOutput.capturePhoto(with: settings, delegate: delegate)
    }
  }

  private func storeDelegate(_ id: Int64, _ delegate: PhotoCaptureDelegate) {
    delegatesLock.lock()
    captureDelegates[id] = delegate
    delegatesLock.unlock()
  }

  private func removeDelegate(_ id: Int64) {
    delegatesLock.lock()
    captureDelegates[id] = nil
    delegatesLock.unlock()
  }

  private static func save(data: Data, crop: [Double]?, saveCrop: Bool, promise: Promise) {
    let image = UIImage(data: data)
    var cropData: Data?
    if saveCrop, let crop, crop.count == 4, let image {
      cropData = cropped(image, crop)
    }
    let thumbURI = image.flatMap { writeThumbnail($0) }
    let pixelWidth = Double((image?.size.width ?? 0) * (image?.scale ?? 1))
    let pixelHeight = Double((image?.size.height ?? 0) * (image?.scale ?? 1))

    PHPhotoLibrary.shared().performChanges({
      let request = PHAssetCreationRequest.forAsset()
      request.addResource(with: .photo, data: data, options: nil)
      if let cropData {
        let cropRequest = PHAssetCreationRequest.forAsset()
        cropRequest.addResource(with: .photo, data: cropData, options: nil)
      }
    }) { ok, error in
      if ok {
        promise.resolve([
          "uri": thumbURI ?? "",
          "width": pixelWidth,
          "height": pixelHeight,
          "savedCrop": cropData != nil
        ])
      } else {
        promise.reject("E_SAVE", error?.localizedDescription ?? "Não foi possível salvar na galeria")
      }
    }
  }

  /// Guarda a foto num arquivo temporário para o editor de estilos. Só vai para a galeria no Salvar.
  private static func keepForReview(data: Data, promise: Promise) {
    let ext = data.starts(with: [0xFF, 0xD8]) ? "jpg" : "heic"
    let name = "moldura-captura-\(Int(Date().timeIntervalSince1970 * 1000)).\(ext)"
    let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
    do {
      try data.write(to: url)
    } catch {
      promise.reject("E_WRITE", "Não foi possível guardar a foto: \(error.localizedDescription)")
      return
    }
    let image = UIImage(data: data)
    promise.resolve([
      "path": url.absoluteString,
      "uri": image.flatMap { writeThumbnail($0) } ?? "",
      "width": Double((image?.size.width ?? 0) * (image?.scale ?? 1)),
      "height": Double((image?.size.height ?? 0) * (image?.scale ?? 1)),
      "savedCrop": false
    ])
  }

  private static func cropped(_ image: UIImage, _ crop: [Double]) -> Data? {
    let size = image.size
    let x = max(0, min(1, crop[0]))
    let y = max(0, min(1, crop[1]))
    let w = max(0.01, min(1 - x, crop[2]))
    let h = max(0.01, min(1 - y, crop[3]))
    let rect = CGRect(
      x: x * size.width, y: y * size.height,
      width: w * size.width, height: h * size.height
    ).integral
    let format = UIGraphicsImageRendererFormat()
    format.scale = image.scale
    let renderer = UIGraphicsImageRenderer(size: rect.size, format: format)
    let output = renderer.image { _ in
      image.draw(at: CGPoint(x: -rect.minX, y: -rect.minY))
    }
    return output.jpegData(compressionQuality: 0.95)
  }

  static func writeThumbnail(_ image: UIImage) -> String? {
    let targetWidth: CGFloat = 240
    let ratio = image.size.height / max(1, image.size.width)
    let size = CGSize(width: targetWidth, height: targetWidth * ratio)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let thumb = UIGraphicsImageRenderer(size: size, format: format).image { _ in
      image.draw(in: CGRect(origin: .zero, size: size))
    }
    guard let jpeg = thumb.jpegData(compressionQuality: 0.8) else { return nil }
    let name = "moldura-ultima-\(Int(Date().timeIntervalSince1970 * 1000)).jpg"
    let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
    do {
      try jpeg.write(to: url)
      return url.absoluteString
    } catch {
      return nil
    }
  }
}

final class PhotoCaptureDelegate: NSObject, AVCapturePhotoCaptureDelegate {
  private let completion: (Data?, Error?) -> Void

  init(completion: @escaping (Data?, Error?) -> Void) {
    self.completion = completion
  }

  func photoOutput(
    _ output: AVCapturePhotoOutput,
    didFinishProcessingPhoto photo: AVCapturePhoto,
    error: Error?
  ) {
    if let error {
      completion(nil, error)
    } else {
      completion(photo.fileDataRepresentation(), nil)
    }
  }
}
