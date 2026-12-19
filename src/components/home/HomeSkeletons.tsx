/**
 * Loading placeholders that reserve the same space as the hero chart and the
 * index boxes, so the page does not jump while the dashboard data loads.
 */
export function HeroChartSkeleton() {
  return (
    <div className="hm-chartbox hm-skel" aria-busy="true" aria-label="טוען גרף">
      <div className="hm-prog-row" aria-hidden="true">
        <span className="hm-skel__pause" />
        <div className="hm-prog">
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className="hm-skel__seg" />
          ))}
        </div>
      </div>
      <div className="hm-skel__head" aria-hidden="true">
        <span className="hm-skel__line hm-skel__line--sm" />
        <span className="hm-skel__line" />
      </div>
      <div className="tsc hm-chart hm-skel__plot" aria-hidden="true" />
    </div>
  )
}

export function IndexLedgerSkeleton() {
  return (
    <div className="hm-ledger hm-skel" aria-busy="true" aria-label="טוען מדדים">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="hm-cell" aria-hidden="true">
          <span className="hm-cell__o"><span className="hm-skel__line hm-skel__line--xs" /></span>
          <span className="hm-cell__n"><span className="hm-skel__line hm-skel__line--sm" /></span>
          <span className="hm-cell__v">
            <bdi><span className="hm-skel__block" /></bdi>
            <small>&nbsp;</small>
          </span>
          <span className="hm-cell__c">&nbsp;</span>
          <span className="hm-cell__sp hm-skel__spark" />
          <span className="hm-cell__y"><span className="hm-skel__line hm-skel__line--xs" /></span>
        </div>
      ))}
      <div className="hm-cell hm-cell--all" aria-hidden="true">
        <span className="hm-skel__block hm-skel__btn" />
      </div>
    </div>
  )
}
