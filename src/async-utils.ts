
export { LoadingStatusManager };
export type { ILoadingStatusManager };


interface ILoadingStatusManager {
  // Runs the action and returns its result. If the action takes longer than the delay, the loading status is shown.
  Load<T>(action: () => Promise<T>): Promise<T>;
  // Stops counting all running actions in the loading status and hides it. The actions themselves are not aborted.
  Cancel(): void;
}

/**
 * LoadingStatusManager.Load runs an async process (a fetch from a remote API, for example)
 * and shows the loading status (calls onShowLoading) if the process takes longer than <delay_ms>.
 * A fast process never shows the status.
 *
 * If several processes run at the same time, onShowLoading is called once, when the first of
 * them becomes slow, and onHideLoading is called once, when the last of the shown processes has finished
 * (successfully or not). So a failed process hides the status by itself and Cancel() is not needed for it.
 *
 * LoadingStatusManager.Cancel should be called when the running processes are not interesting anymore:
 * for example, the user has chosen something else, or one of the processes started with Promise.all has
 * failed while the others are still running. Cancel hides the loading status at once and the processes which
 * were started before it do not change the status anymore. Cancel does not abort the processes: their
 * promises are still settled, so the caller has to ignore their results if they are not needed.
 *
 * Example of usage:
 * 1. await loading_manager.Load(() => async_action());
 * 2. try {
 *      [data] = await Promise.all([
 *        loading_manager.Load(() => async_action1()),
 *        loading_manager.Load(() => async_action2())
 *      ]);
 *    } catch(error) {
 *      loading_manager.Cancel(); // the other action can be still running
 *    }
 */
function LoadingStatusManager(
	onShowLoading: () => void,
	onHideLoading: () => void,
	delay_ms = 200
): ILoadingStatusManager {
	let m_active_shown_count = 0;  // Number of running requests whose slowness has been shown in the status
	let m_generation = 0; // Generation of requests, it is changed by Cancel()
	const m_timer_ids = new Set<ReturnType<typeof setTimeout>>();

	return {
		Load,
		Cancel
	};

	async function Load<T>(action: () => Promise<T>): Promise<T> {
		const current_generation = m_generation; // Remember generation at the start of request
		let is_this_request_shown = false;

		const timer_id = setTimeout(() => {
			m_timer_ids.delete(timer_id); // timer has fired, remove it from Set
			if(current_generation !== m_generation) {
				return;
			}

			is_this_request_shown = true;

			// The counter is changed before the callback, so an exception in the callback cannot break the counter
			const is_first_shown = m_active_shown_count === 0;
			m_active_shown_count++;
			if(is_first_shown) {
			  onShowLoading();
			}
		}, delay_ms);

		m_timer_ids.add(timer_id);

		try {
			return await action();
		} finally {
			clearTimeout(timer_id);
			m_timer_ids.delete(timer_id);

			// Count this request out only if Cancel() has not been called since it started
			// (Cancel() has already reset the counter)
			if(current_generation === m_generation && is_this_request_shown) {
				m_active_shown_count--;
				if(m_active_shown_count === 0) {
					onHideLoading();
				}
			}
		}
	}

	function Cancel(): void {
		// The requests started before this call stay running, but they do not affect the status anymore
		m_generation++;
		m_timer_ids.forEach((timer_id) => clearTimeout(timer_id));
		m_timer_ids.clear();

		// If loading status is shown - hide it
		if(m_active_shown_count > 0) {
			m_active_shown_count = 0;
			onHideLoading();
		}
	}
}
