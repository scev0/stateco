
import type {
	CompanyInfo,
	GroupExample,
	IsicDivision,
	IsicGroup,
	IsicItem,
	IsicSection,
} from "./isic-types";
import { COMPANY_DATA } from "./data-companies";
import { EXAMPLES } from "./examples";
import { PRODUCT_EXAMPLES } from "./data-product-examples";

export { DetailView };
export type { IDetailView, IDetailViewCallbacks };


/** Callbacks used by DetailView to report clicks on links inside the card */
interface IDetailViewCallbacks {
	/** A division link was clicked in a section card */
	OnGotoDivision(division_code: string): void;

	/** A group link was clicked in a division card */
	OnGotoGroup(group_code: string): void;

	GetSectionByCode(section_code: string): IsicSection;
}

/** Right column: card of the selected section, division or group */
interface IDetailView {
	GetView(): HTMLElement;
	/** Redraws the card for the given item; null restores the "nothing selected" placeholder */
	UpdateView(item: IsicItem | null): void;
}


/**
 * Right column: card of the selected section, division or group.
 *
 * Usage:
 *   const view = DetailView({ OnGotoDivision, OnGotoGroup });
 *   parent_el.appendChild(view.GetView());
 *   view.UpdateView(group);    // when another item is selected
 *
 * @param callbacks  callbacks for the links inside the card
 */
function DetailView(callbacks: IDetailViewCallbacks): IDetailView {

	// Whether the "Products and services" block is expanded in a group card.
	// Kept here so the user's choice survives switching to another group.
	let m_products_open = true;

	let m_title_el: HTMLElement;
	let m_body_el: HTMLElement;
	const m_elem = _CreateView();

	return {
		GetView: () => m_elem,
		UpdateView
	};


	function UpdateView(item: IsicItem | null): void {
		if(item === null) {
			_ShowPlaceholder();

		} else if("divisions" in item) {
			_RenderSectionCard(item);

		} else if("groups" in item) {
			_RenderDivisionCard(item);

		} else {
			_RenderGroupCard(item);
		}
	}


	function _CreateView(): HTMLElement {
		const elem = (
			<aside className="panel detail">
				<div className="head">
					{ m_title_el =
						<h2 />
					}
				</div>
				{ m_body_el =
					<div className="detail-body" />
				}
			</aside>
		);
		_ShowPlaceholder();

		return elem;
	}

	// Companies of a group (level 3), sorted by market capitalization, largest first
	function _GetCompaniesForGroup(group_code: string): CompanyInfo[] {
		return COMPANY_DATA
			.filter((company) => company.isic_group === group_code)
			.sort((a, b) => b.cap - a.cap);
	}

	// Capitalization text: billions of USD to a readable string; estimated values get the "Estimate:" prefix
	function _FormatCap(cap_billion: number, estimated: boolean | undefined): string {
		let value_text: string;
		if(cap_billion >= 1000) {
			const trln = (cap_billion / 1000).toFixed(1).replace(/\.0$/, "");
			value_text = `$${trln} trillion`;
		} else {
			value_text = `$${cap_billion} billion`;
		}
		return estimated ? `Estimate: ${value_text}` : value_text;
	}


	// ==========================================================
	// Card rendering
	// ==========================================================

	// Common part: set the title and the content of the card
	function _ShowDetail(title: string, nodes: HTMLElement[]): void {
		m_title_el.textContent = title;
		m_body_el.replaceChildren(...nodes);
	}

	// Initial state: nothing is selected
	function _ShowPlaceholder(): void {
		_ShowDetail("Card", [
			<div className="empty">
				Select a section, a division or a group on the left.<br /><br />
				For example: 252 — manufacture of weapons and ammunition.
			</div>
		]);
	}

	// Section card (level 1): name, summary and the list of divisions
	function _RenderSectionCard(section: IsicSection): void {
		const groups_total = section.divisions.reduce((sum, division) => sum + division.groups.length, 0);

		// The division code is kept in the closure, not in an HTML attribute
		const division_links = section.divisions.map((division) => (
			<button className="group-link" onclick={() => callbacks.OnGotoDivision(division.code)}>
				<span className="code">{division.code}</span>
				<span className="info">
					{division.ru}
					<small>{division.groups.length ? `Groups: ${division.groups.length}` : "No third-level groups"}</small>
				</span>
			</button>
		));

		const divisions_block = division_links.length
			? division_links
			: [<p className="muted">This section has no divisions.</p>];

		_ShowDetail(`Section ${section.code}`, [
			<h2>{section.ru}</h2>,
			<div className="official">{section.en}</div>,

			<h3>Section contents</h3>,
			<p className="muted">{`Divisions: ${section.divisions.length}; groups: ${groups_total}`}</p>,

			<h3>{`Divisions (${section.divisions.length})`}</h3>,
			...divisions_block
		]);
	}

	// Division card (level 2): name, section and the list of groups
	function _RenderDivisionCard(division: IsicDivision): void {
		const section = callbacks.GetSectionByCode(division.section);

		// The group code is kept in the closure, not in an HTML attribute
		const group_links = division.groups.map((group) => {
			const example: GroupExample | undefined = EXAMPLES[group.code];

			return (
				<button className="group-link" onclick={() => callbacks.OnGotoGroup(group.code)}>
					<span className="code">{group.code}</span>
					<span className="info">
						{example?.products || group.en}
					</span>
				</button>
			);
		});

		const groups_block = group_links.length
			? group_links
			: [<p className="muted">This division has no third-level groups.</p>];

		_ShowDetail(`Division ${section.code} / ${division.code}`, [
			<h2>{division.ru}</h2>,
			<div className="official">{division.en}</div>,

			<h3>Section</h3>,
			<p className="muted">{`${section.code} — ${section.ru}`}</p>,

			<h3>{`Groups in the division (${division.groups.length})`}</h3>,
			...groups_block
		]);
	}

	// Group card (level 3): examples of products and companies
	function _RenderGroupCard(group: IsicGroup): void {
		const example: GroupExample | undefined = EXAMPLES[group.code];

		const products_text = example?.products
			|| "Activities and results of work listed in the official name of the group.";

		// Detailed list of examples if there is one, otherwise the short text
		const product_items: string[] | undefined = PRODUCT_EXAMPLES[group.code];
		const products_list = product_items
			? <ul>{product_items.map((item) => <li>{item}</li>)}</ul>
			: <ul><li>{products_text}</li></ul>;

		// Companies from COMPANY_DATA, sorted by capitalization
		const companies = _GetCompaniesForGroup(group.code);

		const companies_block = companies.length > 0
			? (
				<ul>
					{companies.map((company) => (
						<li>
							<b>{company.name}</b>{" "}
							<small>{`${company.country} · ${_FormatCap(company.cap, company.estimated)}`}</small>
						</li>
					))}
				</ul>
			)
			: <p className="muted">No companies have been selected for this group yet.</p>;

		// Remember whether the "Products and services" block is expanded or collapsed
		const products_el: HTMLDetailsElement = (
			<details className="collapsible" open={m_products_open}
				ontoggle={() => { m_products_open = products_el.open; }}>
				<summary>Examples of products and services</summary>
				{products_list}
			</details>
		);

		_ShowDetail(`Group ${group.section} / ${group.division} / ${group.code}`, [
			<h2>{example?.products || group.en}</h2>,
			<div className="official">{group.en}</div>,

			products_el,

			<details className="collapsible" open={companies.length > 0}>
				<summary>Examples of companies</summary>
				{companies_block}
			</details>
		]);
	}
}
