import { NextResponse } from "next/server";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import { AuthServiceError } from "@/lib/services/auth.service";
import {
  appSettingsSchema,
  approveUserSchema,
  assignRoleSchema,
  createUserSchema,
  isResourceSlug,
  rejectUserSchema,
  RESOURCES,
  setUserActiveSchema,
} from "@/lib/validators/admin.validators";
import { invalidateAppSettings } from "@/lib/services/settings.service";

function errorResponse(error: unknown) {
  if (error instanceof z.ZodError) {
    return NextResponse.json(
      { message: "Invalid input", fieldErrors: z.flattenError(error).fieldErrors },
      { status: 422 },
    );
  }
  if (error instanceof AuthServiceError) {
    return NextResponse.json({ message: error.message }, { status: error.status });
  }
  console.error("[adminController]", error);
  return NextResponse.json({ message: "Something went wrong. Please try again." }, { status: 500 });
}

/**
 * Route-level admin gate. The database enforces this again (is_admin() inside
 * every admin_* function, and RLS on every table), so this is defense in
 * depth — not the only check. requireRole redirects, which is right for a
 * page but wrong for an API call, so the check is done inline here.
 */
async function guard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new AuthServiceError("Not authenticated.", 401);
  }

  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (!isAdmin) {
    throw new AuthServiceError("You do not have permission to do that.", 403);
  }

  return supabase;
}

export const adminController = {
  async approveUser(request: Request) {
    try {
      const supabase = await guard();
      const input = approveUserSchema.parse(await request.json());
      const profile = await adminService.approveUser(supabase, input.userId, input.role);
      return NextResponse.json({ data: profile });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async rejectUser(request: Request) {
    try {
      const supabase = await guard();
      const input = rejectUserSchema.parse(await request.json());
      const profile = await adminService.rejectUser(supabase, input.userId);
      return NextResponse.json({ data: profile });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async setUserActive(request: Request) {
    try {
      const supabase = await guard();
      const input = setUserActiveSchema.parse(await request.json());
      const profile = await adminService.setUserActive(supabase, input.userId, input.active);
      return NextResponse.json({ data: profile });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async assignRole(request: Request) {
    try {
      const supabase = await guard();
      const input = assignRoleSchema.parse(await request.json());
      const profile = await adminService.assignRole(supabase, input.userId, input.role);
      return NextResponse.json({ data: profile });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async createUser(request: Request) {
    try {
      const supabase = await guard();
      const input = createUserSchema.parse(await request.json());
      const profile = await adminService.createUser(supabase, input);
      return NextResponse.json({ data: profile }, { status: 201 });
    } catch (error) {
      return errorResponse(error);
    }
  },

  // --- global appearance settings ---

  async updateAppSettings(request: Request) {
    try {
      const supabase = await guard();
      const input = appSettingsSchema.parse(await request.json());
      const settings = await adminService.updateAppSettings(supabase, input);
      // These are rendered by the root layout from a cached read, so the
      // cache has to be dropped or the change won't show until it expires.
      invalidateAppSettings();
      return NextResponse.json({ data: settings });
    } catch (error) {
      return errorResponse(error);
    }
  },

  // --- generic academic resource CRUD ---

  async createResource(request: Request, slug: string) {
    try {
      // Guard BEFORE validating the slug, so an unauthenticated caller can't
      // enumerate which resource names exist by comparing 404 against 401.
      const supabase = await guard();
      if (!isResourceSlug(slug)) {
        return NextResponse.json({ message: "Unknown resource." }, { status: 404 });
      }
      const { table, schema } = RESOURCES[slug];
      const values = schema.parse(await request.json());
      const row = await adminService.createResource(supabase, table, normalize(values));
      return NextResponse.json({ data: row }, { status: 201 });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async updateResource(request: Request, slug: string, id: string) {
    try {
      const supabase = await guard();
      if (!isResourceSlug(slug)) {
        return NextResponse.json({ message: "Unknown resource." }, { status: 404 });
      }
      const { table, schema } = RESOURCES[slug];
      const values = schema.parse(await request.json());
      const row = await adminService.updateResource(supabase, table, id, normalize(values));
      return NextResponse.json({ data: row });
    } catch (error) {
      return errorResponse(error);
    }
  },

  async deleteResource(slug: string, id: string) {
    try {
      const supabase = await guard();
      if (!isResourceSlug(slug)) {
        return NextResponse.json({ message: "Unknown resource." }, { status: 404 });
      }
      await adminService.deleteResource(supabase, RESOURCES[slug].table, id);
      return NextResponse.json({ data: { success: true } });
    } catch (error) {
      return errorResponse(error);
    }
  },
};

/** Empty strings from HTML form inputs become NULL, not ''. */
function normalize(values: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(values).map(([k, v]) => [k, v === "" || v === undefined ? null : v]),
  );
}
