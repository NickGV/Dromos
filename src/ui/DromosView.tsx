import { ItemView, WorkspaceLeaf } from 'obsidian';
import { StrictMode } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { PaintingReportContext } from './atoms/paintingBox';
import { HomeScreen, type HomeScreenDeps } from './containers/HomeScreen';

export const VIEW_TYPE_DROMOS = 'dromos-home';

/** Told when the view opens (with the window it lives in, a pop-out's own) and when it closes. */
export interface ViewLifecycle {
	opened(win: Window): void;
	closed(): void;
}

export class DromosView extends ItemView {
	private root: Root | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly deps: HomeScreenDeps,
		private readonly lifecycle?: ViewLifecycle,
	) {
		super(leaf);
		this.navigation = false;
	}

	getViewType(): string {
		return VIEW_TYPE_DROMOS;
	}

	getDisplayText(): string {
		return 'Dromos';
	}

	getIcon(): string {
		return 'footprints';
	}

	onOpen(): Promise<void> {
		this.contentEl.addClass('dromos-root');
		this.root = createRoot(this.contentEl);
		this.root.render(
			<StrictMode>
				<PaintingReportContext.Provider value={this.deps.paintingReporter ?? null}>
					<HomeScreen deps={this.deps} />
				</PaintingReportContext.Provider>
			</StrictMode>,
		);
		this.lifecycle?.opened(this.containerEl.win);
		return Promise.resolve();
	}

	onClose(): Promise<void> {
		this.lifecycle?.closed();
		this.root?.unmount();
		this.root = null;
		this.contentEl.removeClass('dromos-root');
		return Promise.resolve();
	}
}
