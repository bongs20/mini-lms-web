import { NextResponse } from "next/server";
import { listNotificationsForUser } from "@/lib/notifications";
import { getAuthUser } from "@/lib/store";

export async function GET(request: Request) {
  const user = getAuthUser(request);
  if (!user) {
    return NextResponse.json(
      { success: false, error: { message: "Tidak terautentikasi." } },
      { status: 401 }
    );
  }

  try {
    const notifications = await listNotificationsForUser(user.id);
    return NextResponse.json({
      success: true,
      data: { notifications },
    });
  } catch (error) {
    console.error("Gagal memuat notifikasi.", error);
    return NextResponse.json(
      { success: false, error: { message: "Gagal memuat notifikasi." } },
      { status: 500 }
    );
  }
}
