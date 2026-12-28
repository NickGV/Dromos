import { Fragment } from 'react';
import { Icon, type IconRender } from '../atoms/Icon';
import { SealedLetter } from '../atoms/SealedLetter';
import { PhoneDayBars } from '../molecules/PhoneDayBars';
import type { SealedLetterView } from '../presenters/weekLetterView';
import type { CategoriesView, FigureView, MoneyView, PhoneDayView, PhoneView, WeekReportView } from '../presenters/weekReportView';

export interface WeekReportCardProps {
	readonly view: WeekReportView;
	/** Whether the card shows its detail; the container keeps it, folded until opened, on this device. */
	readonly open: boolean;
	/** Unique in the window: the body the toggle controls; the heading is `<bodyId>-title`. */
	readonly bodyId: string;
	/** Opens or folds the card. */
	readonly onToggle: () => void;
	/** Draws the line icons of the two halves. */
	readonly renderIcon: IconRender;
	/** Esdras's letter of the week, sealed at the card's foot (weekly-letter S7); `null` or absent, none is drawn. */
	readonly letter?: { readonly view: SealedLetterView; readonly onOpen: () => void } | null;
}

/** The design's chevron, pointing right while folded; the stylesheet turns it down once open. */
const CHEVRON = 'M6 4l4 4-4 4';
/** The smallest tiny bar of a day with a note, so a quiet day still shows. */
const MIN_MINI_HEIGHT = 12;

/**
 * "Your week" on home (app-reports S7, option C): folded like a campaign card (home-fit S1). Its
 * header row is the toggle, with the week in words. Folded, the phone and the spending in one line,
 * seven tiny bars and the late lines follow it; open, the late lines, the phone (Kairos) and the
 * money (Cheshbon). The body stays mounted and hidden while folded, so the toggle always controls
 * an element. It only reads: its buttons are the toggle and, folded or open, the sealed letter at
 * its foot, which opens in a modal (weekly-letter S7).
 */
export function WeekReportCard({ view, open, bodyId, onToggle, renderIcon, letter = null }: WeekReportCardProps) {
	return (
		<section className="dromos-section dromos-report" aria-labelledby={`${bodyId}-title`}>
			<h2 className="dromos-card-title" id={`${bodyId}-title`}>
				{view.title}
			</h2>
			<article className={open ? 'dromos-panel dromos-campaign-card dromos-report-card is-open' : 'dromos-panel dromos-campaign-card dromos-report-card'}>
				<h3 className="dromos-campaign-card-title">
					<button type="button" className="dromos-campaign-card-toggle" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
						<span className="dromos-campaign-card-name">{view.period}</span>
						<svg className="dromos-campaign-card-chevron" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
							<path d={CHEVRON} />
						</svg>
					</button>
				</h3>
				{open ? null : (
					<div className="dromos-report-fold">
						<div className="dromos-report-fold-row">
							<p className="dromos-report-fold-line">
								{/* Each part stays on one line; the line breaks only between them. */}
								{view.summary.map((part, index) => (
									<Fragment key={part}>
										{index > 0 ? ' · ' : null}
										<span className="dromos-report-fold-part">{part}</span>
									</Fragment>
								))}
							</p>
							{view.phone.kind === 'data' ? <MiniBars days={view.phone.days} /> : null}
						</div>
						<LateLines late={view.late} />
					</div>
				)}
				<div className="dromos-report-body" id={bodyId} hidden={!open}>
					<LateLines late={view.late} />
					<div className="dromos-report-halves">
						<PhoneHalf phone={view.phone} renderIcon={renderIcon} />
						<MoneyHalf money={view.money} renderIcon={renderIcon} />
					</div>
				</div>
				{letter === null ? null : (
					<div className="dromos-week-letter-foot">
						<Letter view={letter.view} onOpen={letter.onOpen} />
					</div>
				)}
			</article>
		</section>
	);
}

/** The sealed letter: whose it is, its days, and whether this device has read it, in words. */
function Letter({ view, onOpen }: { readonly view: SealedLetterView; readonly onOpen: () => void }) {
	return (
		<button type="button" className={view.isNew ? 'dromos-week-letter is-new' : 'dromos-week-letter'} aria-haspopup="dialog" onClick={onOpen}>
			<SealedLetter broken={!view.isNew} />
			<span className="dromos-week-letter-text">
				<span className="dromos-week-letter-name">
					{view.title}
					<span className="dromos-week-letter-dot"> · </span>
					<span className="dromos-week-letter-days">{view.dates}</span>
				</span>
				<span className="dromos-week-letter-from">{view.from}</span>
			</span>
			<span className="dromos-week-letter-state">{view.state}</span>
		</button>
	);
}

/** One quiet line per late app, on the tint, plain words, no alarm. */
function LateLines({ late }: { readonly late: readonly string[] }) {
	return late.length === 0 ? null : (
		<ul className="dromos-report-late">
			{late.map((line) => (
				<li key={line}>{line}</li>
			))}
		</ul>
	);
}

/** The seven tiny bars of the folded row, drawn only: the line beside them says the week in words. */
function MiniBars({ days }: { readonly days: readonly PhoneDayView[] }) {
	return (
		<span className="dromos-report-mini" aria-hidden="true">
			{days.map((day) => (
				<span
					key={day.key}
					className={day.missing ? 'dromos-report-mini-bar is-missing' : day.over ? 'dromos-report-mini-bar is-over' : 'dromos-report-mini-bar'}
					style={day.missing ? undefined : { height: `${Math.max(MIN_MINI_HEIGHT, day.height)}%` }}
				/>
			))}
		</span>
	);
}

function HalfHead({ icon, title, source, renderIcon }: { readonly icon: string; readonly title: string; readonly source: string; readonly renderIcon: IconRender }) {
	return (
		<h4 className="dromos-report-half-head">
			<Icon name={icon} render={renderIcon} className="dromos-report-mark" />
			<span className="dromos-report-half-name">{title}</span>
			<span className="dromos-report-source">{source}</span>
		</h4>
	);
}

function PhoneHalf({ phone, renderIcon }: { readonly phone: PhoneView; readonly renderIcon: IconRender }) {
	return (
		<section className="dromos-report-half is-phone">
			<HalfHead icon="hourglass" title={phone.title} source={phone.source} renderIcon={renderIcon} />
			{phone.kind === 'none' ? (
				<p className="dromos-report-none">{phone.text}</p>
			) : (
				<>
					<p className="dromos-report-total">
						<span className="dromos-report-figure">{phone.total}</span> {phone.totalLabel}
					</p>
					<p className="dromos-report-aside">{phone.average}</p>
					<PhoneDayBars days={phone.days} />
					{phone.over === null ? null : (
						<p className={phone.anyOver ? 'dromos-report-over is-some' : 'dromos-report-over'}>
							{phone.anyOver ? <span className="dromos-report-over-key" aria-hidden="true" /> : null}
							{phone.over}
						</p>
					)}
					<Figures figures={phone.figures} />
				</>
			)}
		</section>
	);
}

/** The four figures under the strip (weekly-letter S2); one that lacks days says over how many it is. */
function Figures({ figures }: { readonly figures: readonly FigureView[] }) {
	return (
		<dl className="dromos-report-figures">
			{figures.map((figure) => (
				<div key={figure.key} className="dromos-report-figures-row">
					<dt>{figure.label}</dt>
					<dd className={figure.missing ? 'is-missing' : undefined}>
						{figure.value}
						{figure.days === null ? null : (
							<>
								{' '}
								<span className="dromos-report-days-note">({figure.days})</span>
							</>
						)}
					</dd>
				</div>
			))}
		</dl>
	);
}

function MoneyHalf({ money, renderIcon }: { readonly money: MoneyView; readonly renderIcon: IconRender }) {
	return (
		<section className="dromos-report-half is-money">
			<HalfHead icon="coins" title={money.title} source={money.source} renderIcon={renderIcon} />
			{money.kind === 'none' ? (
				<p className="dromos-report-none">{money.text}</p>
			) : (
				<>
					<p className="dromos-report-aside">{money.days}</p>
					<dl className="dromos-report-ledger">
						{money.rows.map((row) => (
							<div key={row.label} className="dromos-report-ledger-row">
								<dt>{row.label}</dt>
								<dd>{row.value}</dd>
							</div>
						))}
						<div className="dromos-report-ledger-row is-net">
							<dt>{money.net.label}</dt>
							<dd>{money.net.value}</dd>
						</div>
					</dl>
					{money.categories === null ? null : <Categories categories={money.categories} />}
				</>
			)}
		</section>
	);
}

/** What the week spent by category (weekly-letter S2): name, amount and share in words, the bar beside them only drawn. */
function Categories({ categories }: { readonly categories: CategoriesView }) {
	return (
		<div className="dromos-report-categories">
			<h5 className="dromos-report-categories-title">{categories.title}</h5>
			{categories.none === null ? (
				<ul className="dromos-report-categories-list">
					{categories.items.map((category) => (
						<li key={category.key} className="dromos-report-category">
							<span className="dromos-report-category-name">{category.name}</span>
							<span className="dromos-report-category-amount">
								{category.amount} · {category.share}
							</span>
							<span className="dromos-report-category-track" aria-hidden="true">
								<span className="dromos-report-category-bar" style={{ width: `${category.width}%` }} />
							</span>
						</li>
					))}
				</ul>
			) : (
				<p className="dromos-report-aside">{categories.none}</p>
			)}
		</div>
	);
}
