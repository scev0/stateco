import { Classifier } from "./isic/classifier";
import type { IClassifier } from "./isic/classifier";
import { GdpView } from "./gdp/gdp_view";
import { TabsView } from "./tabs_view";
import type { ITabsView } from "./tabs_view";

export { App };


function App() {

	let m_body_el: HTMLElement;
	let m_tabs_el: ITabsView;
	let m_classifier: IClassifier;

	return {
		Init,
		Run
	};


	function Init(): void {
		m_body_el = document.body || <div />;

		// Tab "ISIC": the ISIC Rev.5 classifier is rendered into its own page element
		const isic_page_el: HTMLElement = <div className="tabs-page" />;
		m_classifier = Classifier(isic_page_el);
		m_classifier.Init();

		// Tab bar, the first added tab ("ISIC") is selected when the site opens.
		// Next tabs (Population, Countries, ...) are added here the same way.
		m_tabs_el = TabsView();
		m_tabs_el.AddTab({ id: "isic", title: "ISIC", content_el: isic_page_el });
		m_tabs_el.AddTab({ id: "gdp", title: "GDP", content_el: GdpView() });

		m_body_el.appendChild(m_tabs_el);
	}

	async function Run(): Promise<void> {
		console.log("App:Run(): start");

		await m_classifier.Run();
	}
}
