import { ImageResponse } from "next/og";

export const runtime = "edge";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = (searchParams.get("title") || "#003 我的博客").slice(0, 80);
  const category = (searchParams.get("category") || "ehipasika").slice(0, 32);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#111111",
          color: "#f5f5f3",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 24,
            letterSpacing: "0.08em",
            color: "rgba(245, 245, 243, 0.72)",
          }}
        >
          <span>EHIPASIKA // #003 我的博客</span>
          <span>{category}</span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          <div
            style={{
              width: 72,
              height: 3,
              backgroundColor: "#f5f5f3",
            }}
          />
          <div
            style={{
              fontSize: title.length > 28 ? 48 : 58,
              fontWeight: 700,
              lineHeight: 1.25,
              color: "#ffffff",
            }}
          >
            {title}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: 22,
            color: "rgba(245, 245, 243, 0.62)",
          }}
        >
          <span>ehipasika.xyz</span>
          <span>SHORT LINK EDITION</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  );
}
