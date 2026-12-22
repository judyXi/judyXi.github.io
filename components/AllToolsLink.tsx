import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TOOLS_PATH } from "@/lib/tools";

/** 工具頁上方回總頁的小連結 */
export default function AllToolsLink({ className = "" }: { className?: string }) {
  return (
    <Link
      href={TOOLS_PATH}
      className={`inline-flex items-center gap-1.5 text-[0.9375rem] font-medium underline-offset-4 hover:underline ${className}`}
    >
      <ArrowLeft size={15} aria-hidden="true" />
      全部免費工具
    </Link>
  );
}
