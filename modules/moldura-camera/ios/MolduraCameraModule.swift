import AVFoundation
@preconcurrency import ExpoModulesCore
import Photos
import UIKit

struct CaptureOptions: Record {
  /// Recorte normalizado [x, y, w, h] na foto em retrato (0..1, origem no canto superior esquerdo).
  @Field var crop: [Double]? = nil
  /// Salva também a versão recortada, além da foto inteira.
  @Field var saveCrop: Bool = false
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

    View(MolduraCameraView.self) {
      Events("onScene", "onReady", "onCameraError")

      Prop("active") { (view: MolduraCameraView, active: Bool?) in
        view.setActive(active ?? true)
      }

      Prop("analysisRate") { (view: MolduraCameraView, hz: Double?) in
        view.setAnalysisRate(hz ?? 8)
      }

      Prop("zoomFactor") { (view: MolduraCameraView, factor: Double?) in
        view.setZoom(factor)
      }

      AsyncFunction("capturePhoto") { (view: MolduraCameraView, options: CaptureOptions, promise: Promise) in
        view.capture(crop: options.crop, saveCrop: options.saveCrop, promise: promise)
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
