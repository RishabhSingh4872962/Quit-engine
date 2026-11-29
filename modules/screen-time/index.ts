import { requireOptionalNativeModule } from 'expo';

interface ScreenTimeModule {
  /** True once the user has allowed Usage access for this app. */
  hasUsageAccess(): boolean;
  /** Opens the system Usage access screen. */
  openUsageAccessSettings(): void;
  /**
   * Foreground time per package for each period between consecutive `boundaries`
   * (epoch ms, ascending). Packages with no use are left out.
   */
  getForegroundTime(packages: string[], boundaries: number[]): Promise<Record<string, number>[]>;
  /** Data sent + received per package per period, in bytes, on mobile networks and on Wi-Fi (whole apps). */
  getDataUsage(packages: string[], boundaries: number[]): Promise<Record<string, { mobile: number; wifi: number }>[]>;
}

/** Android only; null on iOS and web, where the native module doesn't exist. */
export default requireOptionalNativeModule<ScreenTimeModule>('ScreenTime');
