import { DatabaseReader } from "./database/db-reader";
import { DataProvider } from "./database/data-provider";
import type { IDataProvider } from "./database/data-provider";

import { ClassifierView } from "./isic/classifier-view";
import type { IClassifierView } from "./isic/classifier-view";
import { CountriesView } from "./countries/countries-view";
import type { ICountriesView } from "./countries/countries-view";
import { GdpView } from "./gdp/gdp-view";
import { TabsView } from "./tabs-view";
import type { ITabsView } from "./tabs-view";

export { App };


function App() {

	let m_data_provider: IDataProvider;

	let m_body_el: HTMLElement;
	let m_tabs_el: ITabsView;
	let m_classifier_view: IClassifierView;
	let m_countries_view: ICountriesView;
	let m_is_running = false;

	return {
		Init,
		Run
	};


	function Init(): void {
		m_data_provider = DataProvider(DatabaseReader());

		m_body_el = document.body || <div />;

		// Pages of the tabs. The data of a page is loaded when its tab is selected, see _OnTabSelect().
		m_classifier_view = ClassifierView();
		m_countries_view = CountriesView(m_data_provider);

		// Tab bar, the first added tab ("ISIC") is selected when the site opens.
		// Next tabs (Population, ...) are added here the same way.
		m_tabs_el = TabsView({ onselect: _OnTabSelect });
		m_tabs_el.AddTab({ id: "isic", title: "ISIC", content_el: m_classifier_view.GetView() });
		m_tabs_el.AddTab({ id: "gdp", title: "GDP", content_el: GdpView().GetView() });
		m_tabs_el.AddTab({ id: "countries", title: "Countries", content_el: m_countries_view.GetView() });

		m_body_el.appendChild(m_tabs_el);
	}

	async function Run(): Promise<void> {
		// The tab which is selected when the site opens was selected in Init(), before the app was run:
		// load its page now
		m_is_running = true;
		await _OnTabSelect(m_tabs_el.GetSelectedTabId());
	}

	// Loads the page of the selected tab. Every page loads its data only once, so this is safe to call
	// on each selection of a tab.
	async function _OnTabSelect(id: string | null): Promise<void> {
		// Tabs are selected while the app is initialized (Init()): the pages are loaded when it runs
		if(!m_is_running) {
			return;
		}

		switch(id) {
			case "isic":
				await m_classifier_view.Load();
				break;

			case "countries":
				await m_countries_view.Load();
				break;
		}
	}
}
