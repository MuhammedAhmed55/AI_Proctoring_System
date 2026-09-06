import { adminController } from "@/lib/controllers/admin.controller";

export async function POST(request: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  return adminController.createResource(request, slug);
}
