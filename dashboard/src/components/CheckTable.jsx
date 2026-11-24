import { getQueueDelayMs } from '../utils/checkMetrics';

/** Format a check timestamp cleanly for table display. */
function formatCheckedAt(iso) {
  return new Date(iso).toLocaleString();
}

/** Responsive table showing recent checks with region, workerId, and queue wait metrics. */
function CheckTable({ checks }) {
  if (checks.length === 0) {
    return <p className="text-sm text-neutral-500 py-6 text-center">No checks yet.</p>;
  }

  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby="recent-checks-heading"
      className="checks-table-wrapper rounded-lg border border-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
    >
      <table className="checks-table w-full text-left text-sm">
        <caption className="sr-only">Recent monitor check executions</caption>
        <thead className="bg-neutral-900 text-xs uppercase tracking-wider text-neutral-500">
          <tr>
            <th scope="col" className="px-3 py-2.5 font-medium border-b border-neutral-800 whitespace-nowrap">
              Checked
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium border-b border-neutral-800 whitespace-nowrap">
              Status
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium border-b border-neutral-800 whitespace-nowrap">
              Response
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium border-b border-neutral-800 whitespace-nowrap">
              Queue wait
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium border-b border-neutral-800 whitespace-nowrap">
              Region
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium border-b border-neutral-800 whitespace-nowrap">
              Worker
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-800/80">
          {checks.map((check) => {
            const queueDelayMs = getQueueDelayMs(check);
            return (
              <tr key={check._id} className="hover:bg-neutral-800/30 transition-colors">
                <th
                  scope="row"
                  className="px-3 py-2.5 font-medium text-neutral-200 bg-neutral-900 whitespace-nowrap tabular-nums"
                >
                  {formatCheckedAt(check.checkedAt)}
                </th>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span className={check.isUp ? 'text-green-500 font-medium' : 'text-red-500 font-medium'}>
                    {check.isUp ? 'Up' : 'Down'}
                    {check.statusCode != null ? ` · ${check.statusCode}` : ''}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-neutral-200 whitespace-nowrap tabular-nums">
                  {check.responseMs != null ? `${check.responseMs} ms` : '—'}
                </td>
                <td className="px-3 py-2.5 text-neutral-300 whitespace-nowrap tabular-nums">
                  {queueDelayMs != null ? `${queueDelayMs} ms` : '—'}
                </td>
                <td className="px-3 py-2.5 text-neutral-300 whitespace-nowrap">
                  {check.region || '—'}
                </td>
                <td className="px-3 py-2.5 text-neutral-400 font-mono text-xs whitespace-nowrap">
                  {check.workerId || '—'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default CheckTable;
