import { adminController } from "@/lib/controllers/admin.controller";

export async function PATCH(request: Request) {
  return adminController.updateAppSettings(request);
}
