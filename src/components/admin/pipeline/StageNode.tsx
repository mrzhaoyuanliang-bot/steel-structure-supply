type StageStatus = "completed" | "current" | "pending";

type StageNodeProps = {
  label: string;
  status: StageStatus;
  isClickable?: boolean;
  isLast?: boolean;
  onClick?: () => void;
};

const STATUS_STYLES: Record<
  StageStatus,
  { dot: string; dotCore: string; text: string; line: string; halo?: string }
> = {
  completed: {
    dot: "border-emerald-500 bg-emerald-500 text-white shadow-[0_0_0_6px_rgba(16,185,129,0.10)]",
    dotCore: "bg-white/90",
    text: "text-emerald-700",
    line: "bg-emerald-500",
  },
  current: {
    dot: "border-amber-400 bg-amber-300 text-amber-950 shadow-[0_0_0_8px_rgba(251,191,36,0.16)]",
    dotCore: "bg-amber-950",
    text: "text-amber-800",
    line: "bg-gradient-to-r from-amber-300 via-amber-200 to-slate-200",
    halo: "bg-amber-200/40",
  },
  pending: {
    dot: "border-slate-300 bg-white text-slate-400",
    dotCore: "bg-slate-300",
    text: "text-slate-400",
    line: "bg-slate-300/70",
  },
};

export type { StageStatus };

export default function StageNode({
  label,
  status,
  isClickable = false,
  isLast = false,
  onClick,
}: StageNodeProps) {
  const styles = STATUS_STYLES[status];

  return (
    <div className="flex min-w-[102px] flex-1 items-start">
      <button
        type="button"
        onClick={onClick}
        className={[
          "group flex flex-col items-center text-center outline-none",
          isClickable ? "cursor-pointer" : "cursor-not-allowed",
        ].join(" ")}
      >
        <div
          className={[
            "relative flex h-10 w-10 items-center justify-center rounded-full border-2 text-xs font-bold transition-all",
            isClickable
              ? "group-hover:scale-[1.04] group-hover:shadow-[0_0_0_8px_rgba(148,163,184,0.10)]"
              : "",
            styles.dot,
          ].join(" ")}
        >
          {styles.halo ? (
            <span className={["absolute inset-[-6px] rounded-full", styles.halo].join(" ")} />
          ) : null}
          {status === "completed" ? (
            <span className="relative text-[13px] font-black">✓</span>
          ) : (
            <span className={["relative h-2.5 w-2.5 rounded-full", styles.dotCore].join(" ")} />
          )}
        </div>
        <span
          className={[
            "mt-3 text-xs font-semibold leading-tight transition-colors",
            isClickable ? "group-hover:text-slate-900" : "",
            styles.text,
          ].join(" ")}
        >
          {label}
        </span>
      </button>

      {!isLast ? (
        <div className="relative mx-3 mt-5 flex-1">
          <div className="h-[3px] rounded-full bg-slate-200" />
          <div className={["absolute inset-y-0 left-0 rounded-full", styles.line].join(" ")} />
        </div>
      ) : null}
    </div>
  );
}
