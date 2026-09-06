import { adminController } from "@/lib/controllers/admin.controller";

export async function PATCH(request: Request, ctx: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await ctx.params;
  return adminController.updateResource(request, slug, id);
}

export async function DELETE(_request: Request, ctx: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await ctx.params;
  return adminController.deleteResource(slug, id);
}
