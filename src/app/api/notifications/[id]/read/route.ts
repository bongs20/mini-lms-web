import { NextResponse } from "next/server";
import { markNotificationRead } from "@/lib/notifications";
import { getAuthUser } from "@/lib/store";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = getAuthUser(request);
  if (!user) {
    return NextResponse.json(
      { success: false, error: { message: "Tidak terautentikasi." } },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  try {
    const notification = await markNotificationRead(user.id, id);
    if (!notification) {
      return NextResponse.json(
        { success: false, error: { message: "Notifikasi tidak ditemukan." } },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { notification },
    });
  } catch (error) {
    console.error("Gagal memperbarui notifikasi.", error);
    return NextResponse.json(
      { success: false, error: { message: "Gagal memperbarui notifikasi." } },
      { status: 500 }
    );
  }
}
