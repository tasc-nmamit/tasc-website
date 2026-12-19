import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.id || session.user.role === "USER") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await context.params;

  try {
    const form = await db.form.findUnique({
      where: { id },
      include: {
        fields: { orderBy: { order: "asc" } },
        responses: {
          include: { user: true }
        }
      }
    });

    if (!form) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    // Flatten data for export
    const exportData = [];

    for (const res of form.responses) {
      const row: any = {
        "Name": res.user?.name || res.user?.email || "Guest Respondent",
        "Email": res.user?.email || "Anonymous",
        "USN": res.user?.usn || "N/A",
        "Branch": res.user?.branch || "N/A",
        "Year": res.user?.year || "N/A",
        "Submission Date": res.createdAt.toISOString(),
      };

      // Add answers
      const answers = (res.answers as Record<string, any>) || {};
      for (const field of form.fields) {
        let val = answers[field.id];
        if (field.type === "MULTI_SELECT" && val) {
          try {
            const parsed = JSON.parse(val);
            if (Array.isArray(parsed)) {
              val = parsed.join(", ");
            }
          } catch {}
        } else if (field.type === "IMAGE_POLL" && val && Array.isArray(field.options)) {
          const opts = field.options as any[];
          const match = opts.find((opt: any) => opt?.id === val || opt?.label === val);
          if (match?.label) {
            val = match.label;
          }
        }
        row[field.label] = val || "N/A";
      }

      exportData.push(row);
    }

    return NextResponse.json({ 
      formTitle: form.title,
      data: exportData 
    });
  } catch (error) {
    console.error("Export error:", error);
    return NextResponse.json({ error: "Failed to generate export data" }, { status: 500 });
  }
}
