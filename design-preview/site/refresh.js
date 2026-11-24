// Extend the default date range when a new trading day arrives. A historical
// range explicitly selected by the viewer stays on its selected end date.
export function refreshRange(state, previousSessions, nextSessions) {
    if (state.from === previousSessions[0]) state.from = nextSessions[0] || '';
    if (state.to === previousSessions.at(-1)) state.to = nextSessions.at(-1) || '';
    state.tablePage = 0;
}
