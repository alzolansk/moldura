Pod::Spec.new do |s|
  s.name           = 'MolduraCamera'
  s.version        = '0.1.0'
  s.summary        = 'Câmera, Vision e captura do Moldura'
  s.description    = 'Visor AVFoundation, saliência e horizonte via Vision, captura em resolução cheia.'
  s.author         = ''
  s.homepage       = 'https://github.com/alzolansk/moldura'
  s.license        = 'MIT'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true
  s.swift_version  = '5.9'

  s.dependency 'ExpoModulesCore'

  s.frameworks = 'AVFoundation', 'Vision', 'CoreMotion', 'Photos', 'UIKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES'
  }

  s.source_files = "**/*.{h,m,swift}"
end
