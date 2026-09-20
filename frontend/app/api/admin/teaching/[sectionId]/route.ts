import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { adminService } from "@/lib/services/admin.service";
import { AuthServiceError } from "@/lib/services/auth.service";

/**
 * The subjects one section studies, with whoever teaches each.
 *
 * Fetched on demand rather than shipped with the page: the grid only ever
 * shows one section at a time, and preloading every section's staffing would
 * send the whole university to the browser to display four rows.
 *
 * public.admin_section_teaching() calls assert_admin(), so the guard below is
 * defence in depth rather than the only check.
 */
export async function GET(
  _request: Request,
  ctx: { params: Promise<{ sectionId: string }> },
) {
  try {
    const { sectionId } = await ctx.params;
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ message: "Not authenticated." }, { status: 401 });
    }

    const rows = await adminService.getSectionTeaching(supabase, sectionId);
    return NextResponse.json({ data: rows });
  } catch (error) {
    if (error instanceof AuthServiceError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    console.error("[admin/teaching/:sectionId]", error);
    return NextResponse.json({ message: "Something went wrong." }, { status: 500 });
  }
}
