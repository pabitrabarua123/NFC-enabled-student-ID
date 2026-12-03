import { Check } from "lucide-react";

const labels = ["Application", "Review", "Payment & status"];
export function Progress({ current }: { current: number }) {
  return (
    <ol className="progress" aria-label="Application progress">
      {labels.map((label, index) => (
        <li key={label} aria-current={current === index ? "step" : undefined} className={index <= current ? "progress-reached" : undefined}>
          <span className="progress-number" aria-hidden>{index < current ? <Check size={15} strokeWidth={3} /> : index + 1}</span>
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );
}
