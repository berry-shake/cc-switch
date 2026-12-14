export type CredentialStatus =
  | "valid"
  | "expired"
  // 访问令牌过期、刷新令牌还在：客户端下次运行时自己会换新的
  | "refresh_pending"
  | "not_found"
  | "parse_error";

export type PaceWindow = "byTier" | "unknown" | { seconds: number };

export interface QuotaTier {
  name: string;
  /** 服务端返回的额度窗口长度（秒）；当前仅 Codex 明确提供。 */
  windowSeconds?: number | null;
  utilization: number; // 0-100
  resetsAt: string | null;
  paceWindow?: PaceWindow;
  usedValueUsd?: number | null;
  maxValueUsd?: number | null;
  planLabel?: string | null;
}

export interface ExtraUsage {
  isEnabled: boolean;
  monthlyLimit: number | null;
  usedCredits: number | null;
  utilization: number | null;
  currency: string | null;
}

/** ChatGPT 订阅存下的限额重置：每一次的到期时间，先到期的在前，null 表示不过期 */
export interface ResetCredits {
  expiresAt: (string | null)[];
}

/**
 * Google 已停止为个人账号提供 Gemini CLI 服务：后端把这个标记写进 `credentialMessage`
 * （凭据本身没坏，重新登录也没用），界面按它显示本地化说明
 */
export const GEMINI_CLI_DISCONTINUED = "gemini_cli_discontinued";

export interface SubscriptionQuota {
  tool: string;
  credentialStatus: CredentialStatus;
  credentialMessage: string | null;
  success: boolean;
  tiers: QuotaTier[];
  extraUsage: ExtraUsage | null;
  /** 只有 ChatGPT 订阅有；没查到时缺省 */
  resetCredits?: ResetCredits | null;
  /** ChatGPT 订阅买的 Codex Credits 余额（额度用完后才扣）；没有时缺省 */
  creditsBalance?: number | null;
  /** 套餐名（「Pro 200」「AI Pro」「SuperGrok」…），授权中心的账号额度会带；没有时缺省 */
  planName?: string | null;
  error: string | null;
  queriedAt: number | null;
}

export type CodexAnalyticsAccountMode = "workspace" | "personal";

export interface CodexAnalyticsTokenCounts {
  uncachedInputTokens: number;
  cachedInputTokens: number;
  cacheWriteInputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface CodexAnalyticsModelUsage {
  model: string;
  speed: string;
  credits: number;
  tokens: CodexAnalyticsTokenCounts;
}

export interface CodexAnalyticsDailyUsage {
  date: string;
  totals: CodexAnalyticsTokenCounts;
  models: CodexAnalyticsModelUsage[];
  /** 该日有正向模型额度，但总 Token 日报尚无正向记录。 */
  missingTokenData: boolean;
  /** 该日有正向总 Token，但模型/速度额度明细尚无正向记录。 */
  missingModelBreakdown: boolean;
}

/**
 * Codex Web analytics 的脱敏结果。OAuth token 和 account id 始终留在
 * Rust 侧，前端只接收计算所需的每日 Token 与模型/速度信息。
 */
export interface CodexAnalyticsUsage {
  accountMode: CodexAnalyticsAccountMode;
  days: CodexAnalyticsDailyUsage[];
  queriedAt: number;
  /** Present for the validated personal Credits path; never mixed with Token pricing. */
  personalCredits?: CodexPersonalCredits | null;
}

export type CreditDataStatus = "available" | "unavailable" | "invalid";
export type CreditAllocation =
  | "reported"
  | "allocated"
  | "unallocated"
  | "mismatched"
  | "pending";

export interface PersonalCreditModel {
  model: string;
  speed: string;
  credits: number;
}

export interface PersonalCreditDay {
  date: string;
  credits: number | null;
  tokens: { [K in keyof CodexAnalyticsTokenCounts]: number | null };
  models: PersonalCreditModel[];
  unallocatedCredits: number | null;
  allocation: CreditAllocation;
}

export interface CodexPersonalCredits {
  totalsStatus: CreditDataStatus;
  breakdownStatus: CreditDataStatus;
  days: PersonalCreditDay[];
}

export type CodexCredentialSource = "file" | "keyring";

/**
 * Codex 额度接口返回的原始非敏感窗口元数据。
 * `usedPercent=null` 表示服务端尚未同步该字段，不能当成真实的 0%。
 */
export interface CodexQuotaWindow {
  usedPercent: number | null;
  windowSeconds: number | null;
  resetsAt: string | null;
}

export interface CodexQuotaSnapshot {
  quota: SubscriptionQuota;
  /** 即使 usedPercent 缺失，也保留周期长度与重置时间。 */
  quotaWindows?: CodexQuotaWindow[];
  /** 与本次官方额度响应属于同一账号；接口未返回时为 null。 */
  email: string | null;
  credentialSource: CodexCredentialSource;
  /** SHA-256 派生的匿名账号域，不包含 account id 或 token。 */
  credentialScope: string;
}

export interface CodexOfficialUsageSnapshot extends CodexQuotaSnapshot {
  analytics: CodexAnalyticsUsage | null;
  analyticsUnavailable?: boolean;
  queriedAt: number;
}

/** Claude 账号的套餐：Claude Code 记在凭据里（`subscriptionType` / `rateLimitTier`） */
export interface ClaudeAccountPlan {
  subscriptionType: string | null;
  rateLimitTier: string | null;
  /** Claude Code 缓存的服务器套餐显示名（`.claude.json` 的 `oauthAccount.planDisplayName`，如 "Ultra"）；目前只有默认登录的套餐带它 */
  displayName?: string | null;
}

/** 绑号卡的额度，带上这个号的套餐（读不到时缺省） */
export interface ClaudeAccountQuota extends SubscriptionQuota {
  plan?: ClaudeAccountPlan | null;
}

/** Antigravity 账号额度（Enterprise Gateway 在用时附带 `gatewayInUse: true`） */
export interface AgyAccountQuota extends SubscriptionQuota {
  gatewayInUse?: boolean;
}
