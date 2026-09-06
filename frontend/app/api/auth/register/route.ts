import { authController } from "@/lib/controllers/auth.controller";

export async function POST(request: Request) {
  return authController.register(request);
}
