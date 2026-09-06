import { adminController } from "@/lib/controllers/admin.controller";

export async function POST(request: Request) {
  return adminController.setUserActive(request);
}
