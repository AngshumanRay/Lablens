import { S, structuredCall } from "./claude";

/**
 * Optional AI pre-moderation of patient experiences. It never auto-publishes anything risky:
 * the result is "approve", "reject" or "human_review".
 */
export async function moderateExperience(story: string, whatTried: string): Promise<{ decision: "approve" | "reject" | "human_review"; reason: string }> {
  return structuredCall({
    system: `You moderate patient-experience posts for a health app. Approve only genuine first-person experiences that contain no personal identifiers, no advertising, no abuse, and no dangerous advice (e.g. stopping prescribed medicine, unproven cures for serious disease, specific drug doses). Reject spam, abuse or clearly dangerous content. Anything uncertain → human_review.`,
    content: [{ type: "text", text: `What they tried: ${whatTried}\nTheir story: ${story}` }],
    toolName: "moderate",
    toolDescription: "Return the moderation decision.",
    schema: S.obj({ decision: S.enum(["approve", "reject", "human_review"]), reason: S.str() }),
    maxTokens: 1000,
  });
}
