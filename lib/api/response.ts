import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

export function handleApiError(error: unknown) {
  if (error instanceof ApiError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof ZodError) {
    return NextResponse.json({ error: "提交数据不符合要求", details: error.issues }, { status: 400 });
  }
  if (error instanceof SyntaxError) return NextResponse.json({ error: "请求正文不是有效的 JSON" }, { status: 400 });
  if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
    const meta = "meta" in error && typeof error.meta === "object" && error.meta ? error.meta as { target?: unknown } : undefined;
    const target = Array.isArray(meta?.target) ? meta.target.map(String) : [];
    const message = target.includes("name") ? "该产品名称已存在，请确认是否重复开品" : "该唯一字段已存在，请检查后重试";
    return NextResponse.json({ error: message }, { status: 409 });
  }
  console.error("[PSR API]", error);
  return NextResponse.json({ error: "服务器处理失败，请稍后重试" }, { status: 500 });
}
