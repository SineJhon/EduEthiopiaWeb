import { createClient } from "@/lib/supabase/server";
import { apiErrorResponse } from "@/lib/api/auth";
import { platformRpc, rpcArray, rpcObject } from "@/lib/platform/rpc";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data, error } = await platformRpc(supabase).rpc("payment_methods_for_students", {});
    if (error) return Response.json({ error: { code: "unavailable", message: "Payment instructions are unavailable." } }, { status: 503 });
    const methods = rpcArray(data);
    const instructions = new Map<string, string>();
    for (const value of methods) {
      const method = rpcObject(value);
      if (typeof method.method === "string" && typeof method.account_holder === "string"
        && typeof method.account_identifier === "string" && typeof method.instructions === "string") {
        const additional = typeof method.additional_info === "string" && method.additional_info.trim() ? ` ${method.additional_info.trim()}` : "";
        instructions.set(method.method, `${method.account_holder} · ${method.account_identifier}. ${method.instructions}${additional}`.trim());
      }
    }
    return Response.json({
      plans: [{ id: 1, slug: "all-platform", name: "Whole-platform access", department: "*", subject: "*", content_type: "*", amount: 250, currency: "ETB", duration_days: null, free: false }],
      payment_instructions: {
        cbe_instructions: instructions.get("CBE") ?? "",
        telebirr_instructions: instructions.get("Telebirr") ?? "",
      },
      payment_methods: methods,
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
