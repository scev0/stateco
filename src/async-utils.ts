
export { LoadingStatusManager };
export type { ILoadingStatusManager };


interface ILoadingStatusManager {
  Load<T>(action: () => Promise<T>): Promise<T>;
  Cancel(): void;
}

/**
 * LoadingStatusManager.Load run async process (fetch from remote API for example)
 * and shows Loading (calls onShowLoading) after <delay_ms>
 * If user stops or error occured - LoadingStatusManager.Cancel can be called to cancel
 * showing Loading
 *
 * Example of usage:
 * 1. await loading_manager.Load(() => async_action());
 * 2. try {
 *      [data] = await Promise.all([
 *        loading_manager.Load(() => async_action1()),
 *        loading_manager.Load(() => async_action2())
 *      ]);
 *    } catch(error) {
 *      loading_manager.Cancel();
 *    }
 */
function LoadingStatusManager(
	onShowLoading: () => void,
	onHideLoading: () => void,
	delay_ms = 200
): ILoadingStatusManager  {
	let m_active_shown_count = 0;
	let m_generation = 0; // Generation of requests
	const m_timer_ids = new Set<ReturnType<typeof setTimeout>>();

	return {
		Load,
		Cancel
	};

	async function Load<T>(action: () => Promise<T>): Promise<T> {
		const current_generation = m_generation; // Remember generation at the start of request
		let is_this_request_shown = false;

		const timer_id = setTimeout(() => {
			m_timer_ids.delete(timer_id); // timer has done, remove it from Set
			if (current_generation !== m_generation) {
				return;
			}

			is_this_request_shown = true;
			if(m_active_shown_count === 0) {
			  onShowLoading();
			}
			m_active_shown_count++;
		}, delay_ms);

		m_timer_ids.add(timer_id);

		try {
			return await action();
		} finally {
			clearTimeout(timer_id);
			m_timer_ids.delete(timer_id);

			// Clear only if Cancel() has not been called during this request
			if (current_generation === m_generation && is_this_request_shown) {
				m_active_shown_count--;
				if (m_active_shown_count === 0) {
					onHideLoading();
				}
			}
		}
	}

	function Cancel(): void {
		m_generation++; // Invalidate all current requests
		m_timer_ids.forEach((timer_id) => clearTimeout(timer_id));
		m_timer_ids.clear();

		// If loading status is shown - hide it
		if (m_active_shown_count > 0) {
			m_active_shown_count = 0;
			onHideLoading();
		}
	}
}
