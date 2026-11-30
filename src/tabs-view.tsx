
import { HideHTMLElement, ShowHTMLElement } from "./view-utils";

export { TabsView };
export type { ITabsView, ITabProps, ITabsViewProps };


interface ITabProps {
	id: string;               // unique tab id
	title: string;            // text on the tab button
	content_el: HTMLElement;  // tab page, stays in DOM while the tab is not selected
}

interface ITabsViewProps {
	onselect?: (id: string) => void;  // called after another tab has been selected
}

interface ITabsView extends HTMLElement {
	// Adds a tab to the end of the tab bar, the first added tab becomes selected
	AddTab: (tab: ITabProps) => void;
	// Shows the tab page with the given id and hides the others
	SelectTab: (id: string) => void;
	GetSelectedTabId: () => string | null;
}

interface ITabItem {
	props: ITabProps;
	button_el: HTMLElement;
}


/**
 * Horizontal tabs, like tabs in a browser: a tab bar on top and the page of the selected tab below.
 * Pages of all tabs stay in DOM (only hidden), so the state of a page is kept when switching tabs.
 */
function TabsView(props: ITabsViewProps = {}): ITabsView {

	const m_tabs: ITabItem[] = [];
	let m_selected_id: string | null = null;

	let m_bar_el: HTMLElement;
	let m_content_el: HTMLElement;
	const m_elem: ITabsView =
	<div className="tabs-view">
		{ m_bar_el = <div className="tabs-bar" /> }
		{ m_content_el = <div className="tabs-content" /> }
	</div>;

	m_bar_el.setAttribute("role", "tablist");

	m_elem.AddTab = AddTab;
	m_elem.SelectTab = SelectTab;
	m_elem.GetSelectedTabId = GetSelectedTabId;

	return m_elem;


	function AddTab(tab: ITabProps): void {
		if(m_tabs.some((item) => item.props.id === tab.id)) {
			throw new Error(`Tab "${tab.id}" already exists`);
		}

		const button_el: HTMLElement =
			<button className="tabs-tab" type="button"
				onclick={ () => SelectTab(tab.id) }
				onkeydown={ _OnTabKeyDown }
			>
				{ tab.title }
			</button>;
		button_el.setAttribute("role", "tab");
		button_el.setAttribute("aria-selected", "false");
		button_el.tabIndex = -1;   // only the selected tab is reachable with the Tab key

		tab.content_el.classList.add("tabs-panel");
		tab.content_el.setAttribute("role", "tabpanel");
		HideHTMLElement(tab.content_el);

		m_bar_el.appendChild(button_el);
		m_content_el.appendChild(tab.content_el);
		m_tabs.push({ props: tab, button_el });

		if(m_selected_id === null) {
			SelectTab(tab.id);
		}
	}

	function SelectTab(id: string): void {
		if(!m_tabs.some((item) => item.props.id === id)) {
			throw new Error(`Tab "${id}" not found`);
		}
		if(id === m_selected_id) {
			return;
		}

		for(const item of m_tabs) {
			const is_selected = item.props.id === id;

			item.button_el.classList.toggle("selected", is_selected);
			item.button_el.setAttribute("aria-selected", is_selected ? "true" : "false");
			item.button_el.tabIndex = is_selected ? 0 : -1;

			if(is_selected) {
				ShowHTMLElement(item.props.content_el);
			} else {
				HideHTMLElement(item.props.content_el);
			}
		}

		m_selected_id = id;
		props.onselect && props.onselect(id);
	}

	function GetSelectedTabId(): string | null {
		return m_selected_id;
	}

	// Keyboard navigation over the tab bar: Left / Right / Home / End
	function _OnTabKeyDown(event: KeyboardEvent): void {
		const count = m_tabs.length;
		const index = m_tabs.findIndex((item) => item.props.id === m_selected_id);
		let new_index: number;

		switch(event.key) {
			case "ArrowRight":
				new_index = (index + 1) % count;
				break;
			case "ArrowLeft":
				new_index = (index - 1 + count) % count;
				break;
			case "Home":
				new_index = 0;
				break;
			case "End":
				new_index = count - 1;
				break;
			default:
				return;
		}

		event.preventDefault();
		SelectTab(m_tabs[new_index].props.id);
		m_tabs[new_index].button_el.focus();
	}

}
