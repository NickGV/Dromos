import { Platform } from 'obsidian';
import type { LedgerDeviceKind } from '../../domain';

/** What this device is, from Obsidian's `Platform`: the kind part of its ledger note name. */
export function currentDeviceKind(): LedgerDeviceKind {
	if (Platform.isPhone) return 'phone';
	return Platform.isTablet ? 'tablet' : 'desktop';
}
