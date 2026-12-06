import { requireNativeModule, requireNativeView } from 'expo';
import type { ComponentType } from 'react';

import type { MolduraCameraViewProps, NativeModuleShape } from './MolduraCamera.types';

export * from './MolduraCamera.types';

export const MolduraCamera = requireNativeModule<NativeModuleShape>('MolduraCamera');

export const MolduraCameraView = requireNativeView(
  'MolduraCamera'
) as unknown as ComponentType<MolduraCameraViewProps>;
