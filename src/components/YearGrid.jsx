import { MONTHS } from '../utils/wrappedStats';
import './YearGrid.css';

const pad = (n) => String(n).padStart(2, '0');

// 12 rows (months) × 31 columns (days): tall enough to read on a phone.
// `levels` is a Map from YYYY-MM-DD to { level: 0–4, pending? }.
// Colours come from --yg-* variables so each screen can theme it.
export default function YearGrid({ year, levels, selected, onSelect, animate = false, legend = true }) {
  return (
    <div className={`yg ${animate ? 'yg-animate' : ''} ${onSelect ? 'yg-tappable' : ''}`}>
      {MONTHS.map((m, mi) => {
        const daysIn = new Date(year, mi + 1, 0).getDate();
        return (
          <div className="yg-row" key={m}>
            <span className="yg-label">{m[0]}</span>
            {Array.from({ length: 31 }, (_, di) => {
              const ds = `${year}-${pad(mi + 1)}-${pad(di + 1)}`;
              const cell = di < daysIn ? levels.get(ds) : null;
              if (!cell) return <span key={di} className="yg-cell none" />;
              const cls = `yg-cell l${cell.level}${cell.pending ? ' pending' : ''}${selected === ds ? ' selected' : ''}`;
              return (
                <span
                  key={di}
                  className={cls}
                  style={animate ? { animationDelay: `${mi * 40 + di * 6}ms` } : undefined}
                  onClick={onSelect ? (e) => { e.stopPropagation(); onSelect(ds); } : undefined}
                />
              );
            })}
          </div>
        );
      })}
      {legend && (
        <div className="yg-legend">
          <span className="yg-cell l0" /> none
          <span className="yg-cell l1" /> some
          <span className="yg-cell l3" /> most
          <span className="yg-cell l4" /> all
        </div>
      )}
    </div>
  );
}
