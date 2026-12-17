import { useLayoutEffect, useState } from 'react';
import { firstRenderTimer } from '../../application/diagnostics/dromosWork';
import type { WorkReporter } from '../../ports';

type Timer = ReturnType<typeof firstRenderTimer>;

/**
 * Measures the home's first render (perf S11): `<RenderStart>` before the screen starts the clock as React
 * renders it, and `<RenderEnd>` after it stops it once every layout effect of the screen has run. Layout
 * effects run in tree order, so the one in `<RenderEnd>` is the last of the commit. Only the first render
 * is measured; `timer` is made once per open, by {@link newFirstRenderTimer}.
 */
export function RenderStart({ timer }: { readonly timer: Timer | null }) {
	useState(() => timer?.begin());
	return null;
}

export function RenderEnd({ timer }: { readonly timer: Timer | null }) {
	useLayoutEffect(() => timer?.end(), [timer]);
	return null;
}

/** The timer of one open, or `null` where nothing is measured. */
export function newFirstRenderTimer(reporter: WorkReporter | undefined): Timer | null {
	return reporter ? firstRenderTimer(reporter) : null;
}
