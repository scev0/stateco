
export { Progressbar, Resizer, InputWithTitle, InputSelect, RadioButtons };
export type {
	IProgressbar, IResizer, IInputWithTitle, IInputSelect, IInputSelectItem, IRadioButtons, IRadioButtonsItem
};
export { ShowHTMLElement, HideHTMLElement };


interface IProgressbar extends HTMLElement {
	Show: () => void;
	Hide: () => void;
	SetProgress: (progress: number, text: string) => void;
}

function Progressbar(): IProgressbar {
	let m_text_el: HTMLElement;
	let m_slider_el: HTMLElement;
	const m_elem =
	<div className="progressbar hidden">
		{ m_text_el = <div className="progressbar-text" /> }
		{ m_slider_el = <div className="progressbar-slider" /> }
	</div>;

	m_elem.Show = Show;
	m_elem.Hide = Hide;
	m_elem.SetProgress = SetProgress;

	return m_elem;


	function Show(): void {
		ShowHTMLElement(m_elem);
	}

	function Hide(): void {
		HideHTMLElement(m_elem);
	}

	function SetProgress(progress: number, text: string): void {
		progress = Math.round(Math.min(100, Math.max(0, progress)));
		m_slider_el.style.width = progress.toString() + "%";
		m_text_el.textContent = text;
	}
}


interface IResizer extends HTMLElement {
	SetLayoutAndLeftPanelElems: (layout_el: HTMLElement, left_panel_el: HTMLElement) => void;
}

function Resizer(props: {
					min_left_width: number, // minimum width of the left column, px
					min_right_width: number, // minimum width of the right column, px
				}): IResizer
{

	const m_elem =
		<div className="resizer" aria-orientation="vertical"
			title="Потяните, чтобы изменить ширину колонки"
		/>;
	m_elem.setAttribute("role", "separator");

	let m_start_x = 0;       // cursor position at the start of dragging
	let m_start_width = 0;   // width of the left column at the start of dragging

	let m_layout_el: HTMLElement | null = null;
	let m_left_panel_el: HTMLElement | null = null;

	m_elem.addEventListener("pointerdown", _OnPointerDown);
	m_elem.addEventListener("pointermove", _OnPointerMove);
	m_elem.addEventListener("pointerup", _StopResize);
	m_elem.addEventListener("pointercancel", _StopResize);

	m_elem.SetLayoutAndLeftPanelElems = SetLayoutAndLeftPanelElems;

	return m_elem;


	function SetLayoutAndLeftPanelElems(layout_el: HTMLElement, left_panel_el: HTMLElement): void {
		m_layout_el = layout_el;
		m_left_panel_el = left_panel_el;
	}

	function _OnPointerDown(event: PointerEvent): void {
		if(m_left_panel_el === null) {
			return;
		}

		m_start_x = event.clientX;
		m_start_width = m_left_panel_el.getBoundingClientRect().width;

		// Pointer events keep going to the splitter even when the cursor leaves it
		m_elem.setPointerCapture(event.pointerId);
		m_elem.classList.add("dragging");
		document.body.classList.add("resizing");
		event.preventDefault();
	}

	function _OnPointerMove(event: PointerEvent): void {
		if(m_layout_el === null) {
			return;
		}
		if(!m_elem.hasPointerCapture(event.pointerId)) {
			return;
		}

		// Upper limit: the right column must not become narrower than its minimum
		const max_width = Math.max(
			props.min_left_width,
			m_layout_el.clientWidth - m_elem.offsetWidth - props.min_right_width
		);
		const width = m_start_width + (event.clientX - m_start_x);
		const clamped = Math.min(Math.max(width, props.min_left_width), max_width);

		m_layout_el.style.setProperty("--left-col", `${clamped}px`);
	}

	// End of dragging
	function _StopResize(): void {
		m_elem.classList.remove("dragging");
		document.body.classList.remove("resizing");
	}

}


interface IInputWithTitle extends HTMLInputElement {
	GetValue: () => string;
}

function InputWithTitle(props: {
							className?: string;
							value: string,
							title: string,
							is_currency_input?: boolean,
							onchange?: () => void
						}): IInputWithTitle
{
	let m_value = props.value;
	let m_input_el: HTMLInputElement;
	let m_title_el: HTMLElement;
	const m_elem =
	<div className={ "input-with-title" + (props.className ? " " + props.className : "") }>
		{ m_title_el = <div className="title">{ props.title }</div> }
		{ m_input_el =
		<input type="text" className="input" value={ m_value }
			onchange={ _OnInputChange }
			onfocus={ _OnInputFocus }
			onblur={ _OnInputBlur }
		/> }
	</div>;

	if(props.is_currency_input) {
		_SetCurrencyValue();
	}

	m_elem.GetValue = GetValue;

	return m_elem;


	function GetValue(): string {
		return m_value;
	}

	function _OnInputChange(): void {
		m_value = m_input_el.value;
		props.onchange && props.onchange();
	}

	function _OnInputFocus(): void {
		if(props.is_currency_input) {
			m_input_el.value = m_value;
		}
	}

	function _OnInputBlur(): void {
		if(props.is_currency_input) {
			_SetCurrencyValue();
		}
	}

	function _SetCurrencyValue(): void {
		const float_value = parseFloat(m_value);
		if(!isNaN(float_value)) {
			const currency_formatter = new Intl.NumberFormat("en-US");
			m_input_el.value = currency_formatter.format(float_value);
		}
	}
}


interface IInputSelectItem {
	id: string;     // value returned by GetValue() and passed to onchange
	title: string;  // text shown in the list and in the input field
}

interface IInputSelect extends HTMLElement {
	// Replaces the list of values. The current value is kept if it is still in the new list.
	SetItems: (items: IInputSelectItem[]) => void;
	// Id of the selected item, empty string if nothing is selected
	GetValue: () => string;
	// Selects the item with the given id (empty selection if there is no such item), onchange is not called
	SetValue: (id: string) => void;
	// Disables or enables the field: a disabled field cannot get focus and does not open the list
	SetDisabled: (is_disabled: boolean) => void;
}

interface IInputSelectFilterResult {
	items: IInputSelectItem[];  // items to show in the list
	is_found: boolean;          // false if |items| is the whole list: the query is empty or nothing matches it
}

/**
 * Select with a text input and a drop-down list of values.
 *
 * - The whole list is shown when the field gets focus or when the field is empty.
 * - While the user types, the list is filtered:
 *   one letter - values starting with it;
 *   two or more letters - values starting with the text first, then values containing it;
 *   nothing found - the whole list again.
 * - Click on a value selects it and removes focus from the field.
 * - If the field loses focus without a click on a value, the typed text selects a value only when it
 *   equals a value exactly or matches exactly one value. Otherwise the previous value is restored.
 * - Keyboard: Up / Down move the highlight, Enter selects the highlighted value, Escape cancels typing.
 */
function InputSelect(props: {
							className?: string;
							placeholder?: string;
							onchange?: (id: string) => void;
						}): IInputSelect
{
	let m_items: IInputSelectItem[] = [];
	let m_selected_item: IInputSelectItem | null = null;

	let m_shown_items: IInputSelectItem[] = [];  // items currently in the drop-down list
	let m_item_els: HTMLElement[] = [];          // elements of |m_shown_items|, same order
	let m_highlight_index = -1;                  // item highlighted with the keyboard, -1 - none

	let m_is_typed = false;                // the user has changed the text since the field got focus
	let m_is_select_all_pending = false;   // keep the text selected after the mouse button is released

	let m_input_el: HTMLInputElement;
	let m_list_el: HTMLElement;
	const m_elem: IInputSelect =
	<div className={ "input-select" + (props.className ? " " + props.className : "") }>
		{ m_input_el =
		<input type="text" className="input-select-input"
			placeholder={ props.placeholder || "" }
			autocomplete="off"
			oninput={ _OnInput }
			onfocus={ _OnFocus }
			onblur={ _OnBlur }
			onclick={ _OnClick }
			onmouseup={ _OnMouseUp }
			onkeydown={ _OnKeyDown }
		/> }
		{ m_list_el =
		<div className="input-select-list hidden"
			onmousedown={ _OnListMouseDown }
		/> }
	</div>;

	m_input_el.setAttribute("spellcheck", "false");
	m_input_el.setAttribute("role", "combobox");
	m_input_el.setAttribute("aria-autocomplete", "list");
	m_input_el.setAttribute("aria-expanded", "false");
	m_list_el.setAttribute("role", "listbox");

	m_elem.SetItems = SetItems;
	m_elem.GetValue = GetValue;
	m_elem.SetValue = SetValue;
	m_elem.SetDisabled = SetDisabled;

	return m_elem;


	function SetItems(items: IInputSelectItem[]): void {
		const selected_id = m_selected_item ? m_selected_item.id : "";

		m_items = items.slice();
		m_selected_item = m_items.find((item) => item.id === selected_id) || null;
		m_is_typed = false;
		_ShowSelectedTitle();
		_CloseList();
	}

	function GetValue(): string {
		return m_selected_item ? m_selected_item.id : "";
	}

	function SetValue(id: string): void {
		m_selected_item = m_items.find((item) => item.id === id) || null;
		m_is_typed = false;
		_ShowSelectedTitle();
	}

	function SetDisabled(is_disabled: boolean): void {
		m_input_el.disabled = is_disabled;
		m_elem.classList.toggle("disabled", is_disabled);

		if(is_disabled) {
			// Typing in progress is cancelled
			m_is_typed = false;
			_ShowSelectedTitle();
			_CloseList();
		}
	}

	function _ShowSelectedTitle(): void {
		m_input_el.value = m_selected_item ? m_selected_item.title : "";
	}

	function _IsListOpen(): boolean {
		return !m_list_el.classList.contains("hidden");
	}

	// Rules of the list content, see the comment to InputSelect()
	function _FilterItems(query: string): IInputSelectFilterResult {
		const text = query.trim().toLowerCase();
		if(text === "") {
			return { items: m_items, is_found: false };
		}

		const starting: IInputSelectItem[] = [];
		const containing: IInputSelectItem[] = [];
		for(const item of m_items) {
			const index = item.title.toLowerCase().indexOf(text);
			if(index === 0) {
				starting.push(item);
			} else if(index > 0 && text.length >= 2) {
				containing.push(item);
			}
		}

		const found = starting.concat(containing);
		if(found.length === 0) {
			return { items: m_items, is_found: false };
		}
		return { items: found, is_found: true };
	}

	// The item which the typed text stands for: an exact match or the only found item
	function _FindItemForText(query: string): IInputSelectItem | null {
		const text = query.trim().toLowerCase();
		if(text === "") {
			return null;
		}

		const exact = m_items.find((item) => item.title.toLowerCase() === text);
		if(exact) {
			return exact;
		}

		const result = _FilterItems(text);
		return (result.is_found && result.items.length === 1) ? result.items[0] : null;
	}

	function _GetItemsForCurrentText(): IInputSelectItem[] {
		return m_is_typed ? _FilterItems(m_input_el.value).items : m_items;
	}

	function _OpenList(items: IInputSelectItem[]): void {
		m_shown_items = items;
		m_highlight_index = -1;
		m_item_els = items.map((item) => _CreateItemElem(item));

		while(m_list_el.firstChild) {
			m_list_el.removeChild(m_list_el.firstChild);
		}
		m_item_els.forEach((item_el) => m_list_el.appendChild(item_el));

		ShowHTMLElement(m_list_el);
		m_list_el.scrollTop = 0;
		m_input_el.setAttribute("aria-expanded", "true");
	}

	function _CloseList(): void {
		HideHTMLElement(m_list_el);
		m_input_el.setAttribute("aria-expanded", "false");
		m_highlight_index = -1;
	}

	function _CreateItemElem(item: IInputSelectItem): HTMLElement {
		const item_el: HTMLElement =
			<div className={ "input-select-item" + (item === m_selected_item ? " selected" : "") }
				onmousedown={ (event: MouseEvent) => {
					// preventDefault() keeps focus in the input until the value is selected
					event.preventDefault();
					_SelectItem(item);
					m_input_el.blur();
				} }
			>
				{ item.title }
			</div>;
		item_el.setAttribute("role", "option");
		return item_el;
	}

	function _SelectItem(item: IInputSelectItem): void {
		const is_changed = item !== m_selected_item;

		m_is_typed = false;
		m_selected_item = item;
		_ShowSelectedTitle();
		_CloseList();

		if(is_changed) {
			props.onchange && props.onchange(item.id);
		}
	}

	// Scrolls the list so that the selected item is in the middle of it
	function _ScrollToSelectedItem(): void {
		if(!m_selected_item) {
			return;
		}
		const index = m_shown_items.indexOf(m_selected_item);
		if(index < 0) {
			return;
		}
		const item_el = m_item_els[index];
		m_list_el.scrollTop = item_el.offsetTop - (m_list_el.clientHeight - item_el.offsetHeight) / 2;
	}

	// Scrolls the list the minimum needed to show the item
	function _ScrollItemIntoView(item_el: HTMLElement): void {
		const top = item_el.offsetTop;
		const bottom = top + item_el.offsetHeight;

		if(top < m_list_el.scrollTop) {
			m_list_el.scrollTop = top;
		} else if(bottom > m_list_el.scrollTop + m_list_el.clientHeight) {
			m_list_el.scrollTop = bottom - m_list_el.clientHeight;
		}
	}

	function _MoveHighlight(delta: number): void {
		const count = m_shown_items.length;
		if(count === 0) {
			return;
		}

		// Start from the highlighted item, or from the selected one if nothing is highlighted yet
		let start = m_highlight_index;
		if(start < 0 && m_selected_item) {
			start = m_shown_items.indexOf(m_selected_item);
		}

		let index: number;
		if(start < 0) {
			index = delta > 0 ? 0 : count - 1;
		} else {
			index = Math.min(count - 1, Math.max(0, start + delta));
		}

		if(m_highlight_index >= 0) {
			m_item_els[m_highlight_index].classList.remove("highlighted");
		}
		m_highlight_index = index;
		m_item_els[index].classList.add("highlighted");
		_ScrollItemIntoView(m_item_els[index]);
	}

	// Keep focus in the input when the list (for example its scroll bar) is pressed
	function _OnListMouseDown(event: MouseEvent): void {
		event.preventDefault();
	}

	function _OnFocus(): void {
		m_is_typed = false;

		// Select the whole text, so that typing replaces it. Some browsers reset the selection
		// when the mouse button is released, see _OnMouseUp().
		m_is_select_all_pending = true;
		m_input_el.select();

		_OpenList(m_items);
		_ScrollToSelectedItem();
	}

	function _OnBlur(): void {
		if(m_is_typed) {
			const item = _FindItemForText(m_input_el.value);
			m_is_typed = false;
			if(item) {
				_SelectItem(item);
				return;
			}
		}

		// Nothing typed or the text does not stand for a single item: restore the previous value
		_ShowSelectedTitle();
		_CloseList();
	}

	function _OnInput(): void {
		m_is_typed = true;
		m_is_select_all_pending = false;
		_OpenList(_FilterItems(m_input_el.value).items);
	}

	// Click in the field which already has focus and a closed list (after Escape)
	function _OnClick(): void {
		if(!_IsListOpen()) {
			_OpenList(_GetItemsForCurrentText());
			_ScrollToSelectedItem();
		}
	}

	function _OnMouseUp(event: MouseEvent): void {
		if(m_is_select_all_pending) {
			m_is_select_all_pending = false;
			event.preventDefault();
		}
	}

	function _OnKeyDown(event: KeyboardEvent): void {
		m_is_select_all_pending = false;

		switch(event.key) {
			case "ArrowDown":
			case "ArrowUp":
				event.preventDefault();
				if(!_IsListOpen()) {
					_OpenList(_GetItemsForCurrentText());
				}
				_MoveHighlight(event.key === "ArrowDown" ? 1 : -1);
				break;

			case "Enter": {
				let item: IInputSelectItem | null = null;
				if(m_highlight_index >= 0) {
					item = m_shown_items[m_highlight_index];
				} else if(m_is_typed) {
					item = _FindItemForText(m_input_el.value);
				}
				if(item) {
					event.preventDefault();
					_SelectItem(item);
					m_input_el.blur();
				}
				break;
			}

			case "Escape":
				m_is_typed = false;
				_ShowSelectedTitle();
				_CloseList();
				break;
		}
	}
}


interface IRadioButtonsItem {
	id: string;         // value returned by GetValue() and passed to onchange
	title: string;      // text of the button
	tooltip?: string;   // tooltip of the button
}

interface IRadioButtons extends HTMLElement {
	// Id of the selected button
	GetValue: () => string;
	// Selects the button with the given id, onchange is not called
	SetValue: (id: string) => void;
}

// Number of the created groups, it makes unique names of the groups of radio inputs
let g_radio_buttons_count = 0;

/**
 * Group of buttons which work as <input type="radio">: exactly one button is on, a click on another button
 * turns it on and turns the previous one off. The buttons are native radio inputs, so the keyboard
 * (arrows, Tab) works as usual.
 */
function RadioButtons(props: {
							className?: string;
							items: IRadioButtonsItem[];
							value: string;   // id of the button which is on at the start
							onchange?: (id: string) => void;
						}): IRadioButtons
{
	g_radio_buttons_count++;
	const group_name = `radio-buttons-${g_radio_buttons_count}`;

	const m_input_els = new Map<string, HTMLInputElement>();   // radio inputs by id of the item

	const m_elem: IRadioButtons =
	<div className={ "radio-buttons" + (props.className ? " " + props.className : "") }>
		{ props.items.map((item) => _CreateItemElem(item)) }
	</div>;
	m_elem.setAttribute("role", "radiogroup");

	m_elem.GetValue = GetValue;
	m_elem.SetValue = SetValue;

	return m_elem;


	function GetValue(): string {
		let value = "";
		m_input_els.forEach((input_el, id) => {
			if(input_el.checked) {
				value = id;
			}
		});
		return value;
	}

	function SetValue(id: string): void {
		const input_el = m_input_els.get(id);
		if(input_el) {
			input_el.checked = true;
		}
	}

	// The input is hidden and the button is drawn by the title of the label, see "radio-buttons" in index.css
	function _CreateItemElem(item: IRadioButtonsItem): HTMLElement {
		const input_el: HTMLInputElement =
			<input type="radio" name={ group_name } value={ item.id } checked={ item.id === props.value }
				onchange={ () => props.onchange && props.onchange(item.id) }
			/>;
		m_input_els.set(item.id, input_el);

		return (
			<label className="radio-buttons-item" title={ item.tooltip || "" }>
				{ input_el }
				<span className="radio-buttons-title">{ item.title }</span>
			</label>
		);
	}
}


function ShowHTMLElement(elem: HTMLElement): void {
	elem.classList.remove("hidden");
}

function HideHTMLElement(elem: HTMLElement): void {
	elem.classList.add("hidden");
}
