import { NextResponse } from "next/server";
import { chunk_size, overlap_ratio, top_k } from "@/lib/config";

export async function GET() {
  return NextResponse.json({
    chunk_size,
    overlap_ratio,
    top_k,
  });
}
