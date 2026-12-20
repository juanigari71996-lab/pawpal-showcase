import { Capacitor } from '@capacitor/core';

/**
 * Returns true when running inside a native Capacitor shell (Android/iOS).
 * Returns false when running in a regular browser (web deploy).
 */
export const isNative = Capacitor.isNativePlatform();

/**
 * Returns the current platform: 'android' | 'ios' | 'web'
 */
export const platform = Capacitor.getPlatform();
