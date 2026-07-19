import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "JepretYuk! Shared Photo",
  robots: {
    index: false,
    follow: false,
  },
};

type SharePageProps = {
  params: Promise<{ id: string }>;
};

export default async function SharePage({ params }: SharePageProps) {
  const { id } = await params;

  return (
    <main className="min-h-screen bg-[#FFF8F4] px-5 py-8 text-[#35283D]">
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-5">
        <Link href="/" className="font-heading text-3xl font-extrabold text-[#FF5FA2]">
          JepretYuk!
        </Link>
        <Image
          src={`/api/shares/${id}/image`}
          alt="Shared JepretYuk photobooth export"
          width={1200}
          height={1800}
          unoptimized
          className="max-h-[78vh] max-w-full rounded-[8px] border-4 border-white object-contain shadow-[0_18px_50px_rgba(53,40,61,0.18)]"
        />
        <p className="text-center text-sm font-semibold text-[#6B5B73]">
          Shared links expire after 7 days and are not listed publicly.
        </p>
      </div>
    </main>
  );
}
