import CoreImage
import ImageIO
@preconcurrency import ExpoModulesCore
import Photos
import UIKit

/// Estilos aplicados no editor depois da foto. Tudo com Core Image, no aparelho.
enum Looks {
  static let ids = ["natural", "vivido", "dourado", "quente", "frio", "suave", "filme", "arquivo", "pb"]

  private static let context = CIContext()

  struct Failure: Error, CustomStringConvertible {
    let description: String
  }

  static func load(_ path: String) throws -> CIImage {
    let url = URL(string: path).flatMap { $0.isFileURL ? $0 : nil } ?? URL(fileURLWithPath: path)
    guard let image = CIImage(contentsOf: url, options: [.applyOrientationProperty: true]) else {
      throw Failure(description: "Não foi possível abrir a foto")
    }
    return image
  }

  static func apply(_ look: String, to input: CIImage) -> CIImage {
    let extent = input.extent
    var img = input
    switch look {
    case "vivido":
      img = img.applyingFilter("CIVibrance", parameters: ["inputAmount": 0.5])
      img = img.applyingFilter("CIColorControls", parameters: [
        kCIInputContrastKey: 1.08, kCIInputSaturationKey: 1.05,
      ])
    case "dourado":
      img = channelGains(img, r: 1.07, g: 1.02, b: 0.88)
      img = img.applyingFilter("CIVibrance", parameters: ["inputAmount": 0.3])
      img = img.applyingFilter("CIHighlightShadowAdjust", parameters: [
        "inputShadowAmount": 0.3, "inputHighlightAmount": 0.9,
      ])
    case "quente":
      img = channelGains(img, r: 1.06, g: 1.0, b: 0.92)
    case "frio":
      img = channelGains(img, r: 0.93, g: 1.0, b: 1.07)
    case "suave":
      img = img.applyingFilter("CIHighlightShadowAdjust", parameters: [
        "inputShadowAmount": 0.5, "inputHighlightAmount": 0.85,
      ])
      img = img.applyingFilter("CIColorControls", parameters: [
        kCIInputContrastKey: 0.92, kCIInputSaturationKey: 0.88, kCIInputBrightnessKey: 0.02,
      ])
    case "filme":
      img = img.applyingFilter("CIPhotoEffectTransfer")
    case "arquivo":
      img = img.applyingFilter("CIPhotoEffectInstant")
    case "pb":
      img = img.applyingFilter("CIPhotoEffectMono")
    default:
      break
    }
    return img.cropped(to: extent)
  }

  private static func channelGains(_ img: CIImage, r: CGFloat, g: CGFloat, b: CGFloat) -> CIImage {
    return img.applyingFilter("CIColorMatrix", parameters: [
      "inputRVector": CIVector(x: r, y: 0, z: 0, w: 0),
      "inputGVector": CIVector(x: 0, y: g, z: 0, w: 0),
      "inputBVector": CIVector(x: 0, y: 0, z: b, w: 0),
    ])
  }

  private static func scaled(_ img: CIImage, maxSide: CGFloat) -> CIImage {
    let side = max(img.extent.width, img.extent.height)
    guard side > maxSide, side > 0 else { return img }
    let s = maxSide / side
    let out = img.transformed(by: CGAffineTransform(scaleX: s, y: s))
    return out.transformed(by: CGAffineTransform(translationX: -out.extent.minX, y: -out.extent.minY))
  }

  private static func writeJPEG(_ img: CIImage, tag: String) throws -> String {
    let name = "moldura-estilo-\(tag)-\(UUID().uuidString.prefix(8)).jpg"
    let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
    let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
    guard let data = context.jpegRepresentation(
      of: img, colorSpace: srgb,
      options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.85])
    else {
      throw Failure(description: "Não foi possível gerar a prévia")
    }
    try data.write(to: url)
    return url.absoluteString
  }

  static func renderAll(path: String, maxSide: CGFloat) throws -> [String: String] {
    let small = scaled(try load(path), maxSide: maxSide)
    var out: [String: String] = [:]
    for id in ids {
      out[id] = try writeJPEG(apply(id, to: small), tag: id)
    }
    return out
  }

  static func render(path: String, look: String, maxSide: CGFloat) throws -> String {
    let img = scaled(try load(path), maxSide: maxSide)
    return try writeJPEG(apply(look, to: img), tag: look)
  }

  static func discard(path: String) {
    let url = URL(string: path).flatMap { $0.isFileURL ? $0 : nil } ?? URL(fileURLWithPath: path)
    try? FileManager.default.removeItem(at: url)
  }

  static func save(path: String, look: String, crop: [Double]?, saveCrop: Bool, promise: Promise) {
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        let url = URL(string: path).flatMap { $0.isFileURL ? $0 : nil } ?? URL(fileURLWithPath: path)
        let original = try load(path)
        // Sem estilo, salva o arquivo original da câmera (mantém os metadados).
        let mainData: Data
        if look == "natural" {
          mainData = try Data(contentsOf: url)
        } else {
          mainData = try encode(apply(look, to: original))
        }

        var cropData: Data?
        if saveCrop, let crop, crop.count == 4 {
          let e = original.extent
          let x = max(0, min(1, crop[0])), y = max(0, min(1, crop[1]))
          let w = max(0.01, min(1 - x, crop[2])), h = max(0.01, min(1 - y, crop[3]))
          // Core Image tem origem embaixo à esquerda.
          let rect = CGRect(
            x: e.minX + x * e.width, y: e.minY + (1 - y - h) * e.height,
            width: w * e.width, height: h * e.height
          ).integral
          let styled = apply(look, to: original).cropped(to: rect)
          cropData = try encode(styled.transformed(by: CGAffineTransform(translationX: -rect.minX, y: -rect.minY)))
        }

        let thumb = UIImage(data: mainData).flatMap { MolduraCameraView.writeThumbnail($0) } ?? ""

        PHPhotoLibrary.shared().performChanges({
          PHAssetCreationRequest.forAsset().addResource(with: .photo, data: mainData, options: nil)
          if let cropData {
            PHAssetCreationRequest.forAsset().addResource(with: .photo, data: cropData, options: nil)
          }
        }) { ok, error in
          if ok {
            discard(path: path)
            promise.resolve(["uri": thumb, "savedCrop": cropData != nil])
          } else {
            promise.reject("E_SAVE", error?.localizedDescription ?? "Não foi possível salvar na galeria")
          }
        }
      } catch {
        promise.reject("E_EDIT", "\(error)")
      }
    }
  }

  private static func encode(_ img: CIImage) throws -> Data {
    let space = CGColorSpace(name: CGColorSpace.displayP3) ?? CGColorSpace(name: CGColorSpace.sRGB)!
    if let heif = context.heifRepresentation(
      of: img, format: .RGBA8, colorSpace: space,
      options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.9])
    {
      return heif
    }
    guard let jpeg = context.jpegRepresentation(
      of: img, colorSpace: space,
      options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.92])
    else {
      throw Failure(description: "Não foi possível gerar a foto")
    }
    return jpeg
  }
}
