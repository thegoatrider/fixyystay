import { cn } from "@/lib/utils"

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: "light" | "dark"
}

function Skeleton({
  className,
  tone = "light",
  ...props
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-md skeleton-shimmer",
        tone === "dark"
          ? "bg-white/10 skeleton-shimmer-dark"
          : "bg-gray-200/85",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
