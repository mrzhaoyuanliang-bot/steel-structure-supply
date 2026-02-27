// 统一错误处理中间件和工具
import { NextResponse } from "next/server";
import { ApiResponse } from "@/types/common";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * 标准错误类型
 */
export enum ErrorCode {
  // 通用错误
  INTERNAL_SERVER_ERROR = "INTERNAL_SERVER_ERROR",
  INVALID_REQUEST = "INVALID_REQUEST",
  UNAUTHORIZED = "UNAUTHORIZED",
  FORBIDDEN = "FORBIDDEN",
  NOT_FOUND = "NOT_FOUND",

  // 业务逻辑错误
  VALIDATION_ERROR = "VALIDATION_ERROR",
  BUSINESS_ERROR = "BUSINESS_ERROR",
  RESOURCE_CONFLICT = "RESOURCE_CONFLICT",

  // 数据库错误
  DATABASE_ERROR = "DATABASE_ERROR",
  DATABASE_CONNECTION_ERROR = "DATABASE_CONNECTION_ERROR",

  // 认证错误
  TOKEN_EXPIRED = "TOKEN_EXPIRED",
  TOKEN_INVALID = "TOKEN_INVALID",

  // 文件上传错误
  FILE_TOO_LARGE = "FILE_TOO_LARGE",
  FILE_TYPE_NOT_ALLOWED = "FILE_TYPE_NOT_ALLOWED",
  UPLOAD_FAILED = "UPLOAD_FAILED",

  // 价格计算错误
  PRICING_ERROR = "PRICING_ERROR",
  INVALID_PRICE_RULE = "INVALID_PRICE_RULE",

  // 收藏相关错误
  FAVORITE_LIMIT_EXCEEDED = "FAVORITE_LIMIT_EXCEEDED",
  FAVORITE_ALREADY_EXISTS = "FAVORITE_ALREADY_EXISTS",
}

/**
 * 自定义错误类
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly isOperational: boolean;
  public readonly details?: unknown;

  constructor(
    message: string,
    statusCode: number = 500,
    code: ErrorCode = ErrorCode.INTERNAL_SERVER_ERROR,
    isOperational: boolean = true,
    details?: unknown
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    this.details = details;

    // 确保堆栈跟踪正确
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * 预定义的业务错误
 */
export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, ErrorCode.VALIDATION_ERROR, true, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string = "未授权访问") {
    super(message, 401, ErrorCode.UNAUTHORIZED);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string = "资源") {
    super(`${resource}不存在`, 404, ErrorCode.NOT_FOUND);
  }
}

export class BusinessError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, ErrorCode.BUSINESS_ERROR, true, details);
  }
}

export class PricingError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 400, ErrorCode.PRICING_ERROR, true, details);
  }
}

export class DatabaseError extends AppError {
  constructor(message: string, originalError?: unknown) {
    super(message, 500, ErrorCode.DATABASE_ERROR, true, originalError);
  }
}

/**
 * 错误处理工具类
 */
export class ErrorHandler {
  private static readonly DEFAULT_ERROR_MESSAGE = "服务器内部错误";
  private static readonly MAX_ERROR_DETAILS_LENGTH = 1000;

  /**
   * 处理错误并返回标准化的API响应
   */
  static handle(error: unknown): NextResponse<ApiResponse> {
    // 如果是已知的AppError，直接处理
    if (error instanceof AppError) {
      return ErrorHandler.handleAppError(error);
    }

    // 处理Prisma错误
    if (ErrorHandler.isPrismaError(error)) {
      return ErrorHandler.handlePrismaError(error as unknown);
    }

    // 处理JWT错误
    if (ErrorHandler.isJWTError(error)) {
      return ErrorHandler.handleJWTError(error as unknown);
    }

    // 处理验证错误
    if (error instanceof Error && error.name === "ValidationError") {
      return ErrorHandler.handleValidationError(error);
    }

    // 处理未知错误
    return ErrorHandler.handleUnknownError(error);
  }

  /**
   * 处理AppError
   */
  private static handleAppError(error: AppError): NextResponse<ApiResponse> {
    // 记录错误日志
    ErrorHandler.logError(error);

    const response: ApiResponse = {
      ok: false,
      error: error.message,
      ...(process.env.NODE_ENV === "development" && {
        code: error.code,
        stack: error.stack,
        details: error.details,
      }),
    };

    return NextResponse.json(response, { status: error.statusCode });
  }

  /**
   * 处理Prisma数据库错误
   */
  private static handlePrismaError(error: unknown): NextResponse<ApiResponse> {
    ErrorHandler.logError(error, "Prisma Error");
    const record = isRecord(error) ? error : {};
    const code = typeof record.code === "string" ? record.code : undefined;

    // Prisma唯一约束错误
    if (code === "P2002") {
      const meta = isRecord(record.meta) ? record.meta : {};
      const target = (meta as { target?: unknown }).target;
      const field = Array.isArray(target) && target[0] ? String(target[0]) : "字段";
      return NextResponse.json(
        {
          ok: false,
          error: `${field}已存在，请使用其他值`,
          code: ErrorCode.RESOURCE_CONFLICT,
        },
        { status: 409 }
      );
    }

    // Prisma记录未找到
    if (code === "P2025") {
      return NextResponse.json(
        {
          ok: false,
          error: "记录不存在",
          code: ErrorCode.NOT_FOUND,
        },
        { status: 404 }
      );
    }

    // Prisma外键约束错误
    if (code === "P2003") {
      return NextResponse.json(
        {
          ok: false,
          error: "关联数据不存在或已被删除",
          code: ErrorCode.BUSINESS_ERROR,
        },
        { status: 400 }
      );
    }

    // 其他Prisma错误
    return NextResponse.json(
      {
        ok: false,
        error: "数据库操作失败",
        code: ErrorCode.DATABASE_ERROR,
        ...(process.env.NODE_ENV === "development" && {
          details: {
            prismaCode: code,
            meta: record.meta,
          },
        }),
      },
      { status: 500 }
    );
  }

  /**
   * 处理JWT错误
   */
  private static handleJWTError(error: unknown): NextResponse<ApiResponse> {
    ErrorHandler.logError(error, "JWT Error");
    const record = isRecord(error) ? error : {};
    const name = typeof record.name === "string" ? record.name : undefined;

    if (name === "TokenExpiredError") {
      return NextResponse.json(
        {
          ok: false,
          error: "登录已过期，请重新登录",
          code: ErrorCode.TOKEN_EXPIRED,
        },
        { status: 401 }
      );
    }

    if (name === "JsonWebTokenError") {
      return NextResponse.json(
        {
          ok: false,
          error: "无效的登录凭证",
          code: ErrorCode.TOKEN_INVALID,
        },
        { status: 401 }
      );
    }

    return NextResponse.json(
      {
        ok: false,
        error: "认证失败",
        code: ErrorCode.TOKEN_INVALID,
      },
      { status: 401 }
    );
  }

  /**
   * 处理验证错误
   */
  private static handleValidationError(error: Error): NextResponse<ApiResponse> {
    ErrorHandler.logError(error, "Validation Error");

    return NextResponse.json(
      {
        ok: false,
        error: "输入数据验证失败",
        code: ErrorCode.VALIDATION_ERROR,
        ...(process.env.NODE_ENV === "development" && {
          details: (error as Error).message,
        }),
      },
      { status: 400 }
    );
  }

  /**
   * 处理未知错误
   */
  private static handleUnknownError(error: unknown): NextResponse<ApiResponse> {
    const errorMessage =
      error instanceof Error ? error.message : ErrorHandler.DEFAULT_ERROR_MESSAGE;

    ErrorHandler.logError(error, "Unknown Error");

    return NextResponse.json(
      {
        ok: false,
        error: ErrorHandler.DEFAULT_ERROR_MESSAGE,
        code: ErrorCode.INTERNAL_SERVER_ERROR,
        ...(process.env.NODE_ENV === "development" && {
          stack: error instanceof Error ? error.stack : undefined,
          details: errorMessage,
        }),
      },
      { status: 500 }
    );
  }

  /**
   * 检查是否为Prisma错误
   */
  private static isPrismaError(error: unknown): boolean {
    return (
      isRecord(error) &&
      typeof error.code === "string" &&
      error.code.startsWith("P")
    );
  }

  /**
   * 检查是否为JWT错误
   */
  private static isJWTError(error: unknown): boolean {
    return (
      isRecord(error) &&
      typeof error.name === "string" &&
      ["TokenExpiredError", "JsonWebTokenError"].includes(error.name)
    );
  }

  /**
   * 记录错误日志
   */
  private static logError(error: unknown, context?: string): void {
    const timestamp = new Date().toISOString();
    const errorInfo = {
      timestamp,
      context,
      message: error instanceof Error ? (error as Error).message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      ...(error instanceof AppError && {
        code: error.code,
        statusCode: error.statusCode,
        details: error.details,
      }),
    };

    if (process.env.NODE_ENV === "production") {
      // 生产环境：结构化日志记录
      console.error(JSON.stringify(errorInfo));
    } else {
      // 开发环境：详细日志
      console.error(`[${context || "Error"}]`, errorInfo);
    }
  }
}

/**
 * API路由包装器，自动处理错误
 */
export function withErrorHandler<T extends unknown[], R>(handler: (...args: T) => Promise<R>) {
  return async (...args: T): Promise<R | NextResponse<ApiResponse>> => {
    try {
      return await handler(...args);
    } catch (error) {
      return ErrorHandler.handle(error);
    }
  };
}

/**
 * 异步错误处理包装器
 */
export async function asyncWithErrorHandling<T>(
  asyncFn: () => Promise<T>
): Promise<{ data?: T; error?: AppError }> {
  try {
    const data = await asyncFn();
    return { data };
  } catch (error) {
    if (error instanceof AppError) {
      return { error };
    }

    // 将未知错误转换为AppError
    const appError = new AppError(
      error instanceof Error ? (error as Error).message : "未知错误",
      500,
      ErrorCode.INTERNAL_SERVER_ERROR
    );

    return { error: appError };
  }
}

/**
 * 创建标准成功响应
 */
export function createSuccessResponse<T>(data: T, message?: string): NextResponse<ApiResponse<T>> {
  return NextResponse.json({
    ok: true,
    data,
    ...(message && { msg: message }),
  });
}

/**
 * 创建标准错误响应
 */
export function createErrorResponse(
  message: string,
  statusCode: number = 400,
  code: ErrorCode = ErrorCode.INVALID_REQUEST,
  details?: unknown
): NextResponse<ApiResponse> {
  return NextResponse.json(
    {
      ok: false,
      error: message,
      code,
      ...(process.env.NODE_ENV === "development" && { details }),
    },
    { status: statusCode }
  );
}

/**
 * 验证输入参数
 */
export function validateInput(data: unknown, rules: ValidationRule[]): void {
  const errors: string[] = [];
  const record = isRecord(data) ? data : {};

  for (const rule of rules) {
    const value = record[rule.field];

    // 必填验证
    if (rule.required && (value === undefined || value === null || value === "")) {
      errors.push(`${rule.label || rule.field}不能为空`);
      continue;
    }

    // 如果字段不存在且不是必填，跳过其他验证
    if (value === undefined || value === null) {
      continue;
    }

    // 类型验证
    if (rule.type && !validateType(value, rule.type)) {
      errors.push(`${rule.label || rule.field}类型不正确，期望${rule.type}类型`);
    }

    // 自定义验证
    if (rule.validator && !rule.validator(value)) {
      errors.push(rule.message || `${rule.label || rule.field}格式不正确`);
    }

    // 范围验证
    if (rule.min !== undefined) {
      const numValue = typeof value === "number" ? value : Number(value);
      if (Number.isFinite(numValue) && numValue < rule.min) {
        errors.push(`${rule.label || rule.field}不能小于${rule.min}`);
      }
    }

    if (rule.max !== undefined) {
      const numValue = typeof value === "number" ? value : Number(value);
      if (Number.isFinite(numValue) && numValue > rule.max) {
        errors.push(`${rule.label || rule.field}不能大于${rule.max}`);
      }
    }

    // 长度验证
    if (rule.minLength !== undefined && String(value).length < rule.minLength) {
      errors.push(`${rule.label || rule.field}长度不能少于${rule.minLength}个字符`);
    }

    if (rule.maxLength !== undefined && String(value).length > rule.maxLength) {
      errors.push(`${rule.label || rule.field}长度不能超过${rule.maxLength}个字符`);
    }
  }

  if (errors.length > 0) {
    throw new ValidationError("输入验证失败", { errors });
  }
}

/**
 * 验证规则接口
 */
export interface ValidationRule {
  field: string;
  label?: string;
  required?: boolean;
  type?: "string" | "number" | "boolean" | "email" | "url";
  validator?: (value: unknown) => boolean;
  message?: string;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
}

/**
 * 错误码到消息的映射
 */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  [ErrorCode.INTERNAL_SERVER_ERROR]: "服务器内部错误",
  [ErrorCode.INVALID_REQUEST]: "请求参数无效",
  [ErrorCode.UNAUTHORIZED]: "未授权访问",
  [ErrorCode.FORBIDDEN]: "禁止访问",
  [ErrorCode.NOT_FOUND]: "资源不存在",
  [ErrorCode.VALIDATION_ERROR]: "输入数据验证失败",
  [ErrorCode.BUSINESS_ERROR]: "业务逻辑错误",
  [ErrorCode.RESOURCE_CONFLICT]: "资源冲突",
  [ErrorCode.DATABASE_ERROR]: "数据库错误",
  [ErrorCode.DATABASE_CONNECTION_ERROR]: "数据库连接错误",
  [ErrorCode.TOKEN_EXPIRED]: "登录已过期",
  [ErrorCode.TOKEN_INVALID]: "无效的登录凭证",
  [ErrorCode.FILE_TOO_LARGE]: "文件太大",
  [ErrorCode.FILE_TYPE_NOT_ALLOWED]: "不支持的文件类型",
  [ErrorCode.UPLOAD_FAILED]: "文件上传失败",
  [ErrorCode.PRICING_ERROR]: "价格计算错误",
  [ErrorCode.INVALID_PRICE_RULE]: "无效的价格规则",
  [ErrorCode.FAVORITE_LIMIT_EXCEEDED]: "收藏数量超出限制",
  [ErrorCode.FAVORITE_ALREADY_EXISTS]: "已收藏该产品",
};

// 类型验证辅助函数
function validateType(value: unknown, type: string): boolean {
  switch (type) {
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number" && !isNaN(value);
    case "boolean":
      return typeof value === "boolean";
    case "email":
      return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
    case "url":
      return typeof value === "string" && /^https?:\/\/.+/.test(value);
    default:
      return true;
  }
}
