import { authController } from "@/lib/controllers/auth.controller";

export async function POST() {
  return authController.logout();
}
