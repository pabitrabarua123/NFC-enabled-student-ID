import Link from "next/link";
import { Portal } from "@/components/shell";

export default function NotFound() {
  return (
    <Portal>
      <div className="panel single-panel">
        <h1>We couldn’t find that page.</h1>
        <p>Check your school’s registration link or return to Campus ID.</p>
        <Link className="button button-primary" href="/">Return home</Link>
      </div>
    </Portal>
  );
}
