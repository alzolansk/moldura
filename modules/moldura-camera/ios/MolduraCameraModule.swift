import AVFoundation
@preconcurrency import ExpoModulesCore
import Photos
import UIKit

struct CaptureOptions: Record {
  /// Recorte normalizado [x, y, w, h] na foto em retrato (0..1, origem no canto superior esquerdo).
  @Field var crop: [Double]? = nil
  /// Salva também a versão recortada, além da foto inteira.
  @Field var saveCrop: Bool = false
  /// Guarda a foto num arquivo temporário para o editor, sem salvar na galeria.
  @Field var review: Bool = false
  /// Giro da foto (videoRotationAngle): 90 em pé, 0 ou 180 deitado.
  @Field var rotation: Double = 90
}

private let settingsKey = "moldura.settings.v1"

public class MolduraCameraModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MolduraCamera")

    AsyncFunction("getPermissions") { () -> [String: String] in
      return [
        "camera": cameraStatusString(AVCaptureDevice.authorizationStatus(for: .video)),
        "photos": photosStatusString(PHPhotoLibrary.authorizationStatus(for: .addOnly))
      ]
    }

    AsyncFunction("requestPermissions") { (promise: Promise) in
      AVCaptureDevice.requestAccess(for: .video) { _ in
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { _ in
          promise.resolve([
            "camera": cameraStatusString(AVCaptureDevice.authorizationStatus(for: .video)),
            "photos": photosStatusString(PHPhotoLibrary.authorizationStatus(for: .addOnly))
          ])
        }
      }
    }

    Function("openAppSettings") {
      DispatchQueue.main.async {
        if let url = URL(string: UIApplication.openSettingsURLString) {
          UIApplication.shared.open(url)
        }
      }
    }

    Function("haptic") { (kind: String) in
      DispatchQueue.main.async {
        switch kind {
        case "success":
          UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "light":
          UIImpactFeedbackGenerator(style: .light).impactOccurred()
        default:
          UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        }
      }
    }

    Function("loadSettings") { () -> String? in
      return UserDefaults.standard.string(forKey: settingsKey)
    }

    Function("saveSettings") { (json: String) in
      UserDefaults.standard.set(json, forKey: settingsKey)
    }

    AsyncFunction("renderLooks") { (path: String, maxSide: Double) -> [String: String] in
      return try Looks.renderAll(path: path, maxSide: CGFloat(maxSide))
    }

    AsyncFunction("renderLook") { (path: String, look: String, maxSide: Double) -> String in
      return try Looks.render(path: path, look: look, maxSide: CGFloat(maxSide))
    }

    AsyncFunction("saveEdited") { (path: String, look: String, crop: [Double]?, saveCrop: Bool, promise: Promise) in
      Looks.save(path: path, look: look, crop: crop, saveCrop: saveCrop, promise: promise)
    }

    Function("discardCapture") { (path: String) in
      Looks.discard(path: path)
    }

    View(MolduraCameraView.self) {
      Events("onScene", "onReady", "onCameraError", "onFocusReset")

      Prop("active") { (view: MolduraCameraView, active: Bool?) in
        view.setActive(active ?? true)
      }

      Prop("analysisRate") { (view: MolduraCameraView, hz: Double?) in
        view.setAnalysisRate(hz ?? 8)
      }

      Prop("zoomFactor") { (view: MolduraCameraView, factor: Double?) in
        view.setZoom(factor)
      }

      Prop("exposureBias") { (view: MolduraCameraView, ev: Double?) in
        view.setExposureBias(ev)
      }

      Prop("flashMode") { (view: MolduraCameraView, mode: String?) in
        view.setFlashMode(mode)
      }

      Prop("shutterSound") { (view: MolduraCameraView, on: Bool?) in
        view.setShutterSound(on)
      }

      AsyncFunction("focusAt") { (view: MolduraCameraView, x: Double, y: Double, lock: Bool) in
        view.focus(x: x, y: y, lock: lock)
      }

      AsyncFunction("capturePhoto") { (view: MolduraCameraView, options: CaptureOptions, promise: Promise) in
        view.capture(
          crop: options.crop, saveCrop: options.saveCrop, review: options.review,
          rotation: options.rotation, promise: promise
        )
      }
    }
  }
}

private func cameraStatusString(_ s: AVAuthorizationStatus) -> String {
  switch s {
  case .authorized: return "granted"
  case .denied, .restricted: return "denied"
  case .notDetermined: return "undetermined"
  @unknown default: return "undetermined"
  }
}

private func photosStatusString(_ s: PHAuthorizationStatus) -> String {
  switch s {
  case .authorized, .limited: return "granted"
  case .denied, .restricted: return "denied"
  case .notDetermined: return "undetermined"
  @unknown default: return "undetermined"
  }
}
