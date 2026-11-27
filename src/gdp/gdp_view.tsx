export { GdpView };
export type { IGdpView };


interface IGdpView {
	// Page element, built when the view is created. It is always the same element.
	GetView: () => HTMLElement;
}

/**
 * Page of the "GDP" tab: GDP chart by years for the whole world and for each country.
 * Empty for now, the chart will be added later.
 */
function GdpView(): IGdpView {
	const m_elem: HTMLElement = <div className="gdp-view" />;

	return {
		GetView,
	};


	function GetView(): HTMLElement {
		return m_elem;
	}
}
