"use client";

import { useState } from "react";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import rehypeRaw from "rehype-raw";
import "highlight.js/styles/github.css";
import { useSiteSettings } from "@/hooks/useSiteSettings";
import { MessageCircle } from "lucide-react";
import PhoneSelectModal from "@/components/site/PhoneSelectModal";
import WechatQrModal from "@/components/site/WechatQrModal";
import { getProjectDisplay, FALLBACK_PROJECT_CONTENT } from "@/data/projectDisplayData";

interface ProjectDetailClientProps {
  code: string;
  project: {
    id: number;
    title: string;
    summary?: string;
    heroImage?: string;
    contentMd?: string;
    galleryJson?: string[];
    galleryThumbJson?: Array<{ original: string; thumbnail: string }>;
  };
}

export default function ProjectDetailClient({ code, project }: ProjectDetailClientProps) {
  const [showQR, setShowQR] = useState(false);
  const [showPhone, setShowPhone] = useState(false);
  const [galleryLimit, setGalleryLimit] = useState(6); // 首屏显示6张图片
  const { settings } = useSiteSettings();

  // Display-layer English mapping; never render raw Chinese DB contentMd
  const display = getProjectDisplay(code);
  const displayTitle = display?.title ?? project.title;
  const displaySummary = display?.summary ?? project.summary;
  const displayContent = display?.content ?? (project.contentMd ? FALLBACK_PROJECT_CONTENT : undefined);

  const companyName = settings?.company_name || settings?.site_name || "Gangxintong Steel";
  const wechatQrUrls = settings?.wechat_qrcode_urls?.length
    ? settings.wechat_qrcode_urls
    : [settings?.wechat_qrcode_url || "/images/wechat_qrcode.webp"];
  const phoneList = settings?.phone_list?.length ? settings.phone_list : ["15620702717"];

  // 处理图库数据
  const galleryImages: string[] = Array.isArray(project.galleryJson) ? project.galleryJson : [];
  const galleryThumbnails = Array.isArray(project.galleryThumbJson) ? project.galleryThumbJson : [];

  // 创建原图到缩略图的映射
  const thumbnailMap = new Map<string, string>();
  galleryThumbnails.forEach((item) => {
    if (item?.original && item?.thumbnail) {
      thumbnailMap.set(item.original, item.thumbnail);
    }
  });

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900">{displayTitle}</h1>
      <p className="mt-3 text-gray-600 leading-relaxed">
        {displaySummary || "Custom steel fabrication solutions tailored to your specifications, delivery timeline, and budget."}
      </p>

      {project.heroImage ? (
        <div className="mt-6 relative aspect-[16/9] rounded-3xl overflow-hidden border border-gray-200 bg-gray-50">
          <Image
            src={project.heroImage}
            alt={displayTitle}
            fill
            className="object-cover"
            priority
            sizes="(max-width: 768px) 100vw, 768px"
          />
        </div>
      ) : null}

      {/* 图库展示 */}
      {galleryImages.length > 0 && (
        <div className="mt-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Project Gallery</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {galleryImages.slice(0, galleryLimit).map((imgUrl, index) => (
              <div
                key={index}
                className="relative aspect-[4/3] rounded-xl overflow-hidden border border-gray-200 bg-gray-50 group cursor-pointer"
              >
                <a
                  href={imgUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full h-full"
                >
                  <Image
                    src={imgUrl}
                    alt={`${displayTitle} — Gallery ${index + 1}`}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                    sizes="(max-width: 768px) 50vw, 33vw"
                    placeholder="blur"
                    blurDataURL={thumbnailMap.get(imgUrl)}
                  />
                </a>
              </div>
            ))}
          </div>

          {/* 加载更多按钮 */}
          {galleryImages.length > galleryLimit && (
            <div className="mt-6 text-center">
              <button
                onClick={() => setGalleryLimit((prev) => Math.min(prev + 6, galleryImages.length))}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Load More ({galleryImages.length - galleryLimit} remaining)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Markdown 内容渲染 */}
      <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-6">
        <div className="text-sm font-extrabold text-gray-900 mb-4">Project Details</div>
        {displayContent ? (
          <div className="prose prose-sm sm:prose-base max-w-none prose-headings:text-gray-900 prose-p:text-gray-700 prose-li:text-gray-700 prose-strong:text-gray-900 prose-a:text-blue-600 hover:prose-a:text-blue-800 prose-blockquote:border-l-gray-300 prose-blockquote:bg-gray-50 prose-blockquote:p-4 prose-blockquote:rounded-lg">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeHighlight, rehypeRaw]}
              components={{
                h2: ({ ...props }) => (
                  <h2 className="text-2xl font-bold text-gray-900 mt-8 mb-4" {...props} />
                ),
                h3: ({ ...props }) => (
                  <h3 className="text-xl font-semibold text-gray-900 mt-6 mb-3" {...props} />
                ),
                p: ({ ...props }) => (
                  <div className="text-gray-700 leading-relaxed mb-4" {...props} />
                ),
                ul: ({ ...props }) => <ul className="list-disc pl-6 mb-4 space-y-2" {...props} />,
                ol: ({ ...props }) => (
                  <ol className="list-decimal pl-6 mb-4 space-y-2" {...props} />
                ),
                li: ({ ...props }) => <li className="text-gray-700" {...props} />,
                strong: ({ ...props }) => (
                  <strong className="font-semibold text-gray-900" {...props} />
                ),
                a: ({ ...props }) => (
                  <a
                    className="text-blue-600 hover:text-blue-800 underline"
                    target="_blank"
                    rel="noopener noreferrer"
                    {...props}
                  />
                ),
                img: ({ ...props }: React.ComponentProps<"img">) => {
                  const src = typeof props.src === "string" ? props.src : "";
                  return (
                    <span className="block my-6">
                      <Image
                        {...props}
                        src={src}
                        className="rounded-lg border border-gray-200 shadow-sm w-full h-auto"
                        style={{ maxHeight: "400px", objectFit: "contain" }}
                        width={800}
                        height={600}
                        alt={props.alt || ""}
                      />
                    </span>
                  );
                },
                blockquote: ({ ...props }) => (
                  <blockquote
                    className="border-l-4 border-blue-500 bg-blue-50 p-4 my-4 rounded-lg"
                    {...props}
                  />
                ),
                code: ({ className, ...props }) => {
                  const isInline = !className || !className.includes("language-");
                  return isInline ? (
                    <code
                      className="bg-gray-100 text-gray-800 px-1.5 py-0.5 rounded text-sm font-mono"
                      {...props}
                    />
                  ) : (
                    <code
                      className="block bg-gray-100 text-gray-800 p-4 rounded-lg overflow-x-auto text-sm font-mono"
                      {...props}
                    />
                  );
                },
              }}
            >
              {displayContent}
            </ReactMarkdown>
          </div>
        ) : (
          <div className="text-gray-500 text-sm">Content coming soon</div>
        )}
      </div>

      {/* CTA 成交入口 - 使用联系页面的逻辑 */}
      <div className="mt-8 rounded-2xl border border-gray-200 bg-gradient-to-r from-blue-50 to-indigo-50 p-6">
        <div className="text-lg font-bold text-gray-900 mb-2">Get a Quote</div>
        <div className="text-gray-700 mb-6">
          Send us your <span className="font-semibold text-gray-900">specs, quantity &amp; delivery target</span>,
          and we&rsquo;ll prepare a <span className="font-semibold text-blue-600">tailored solution &amp; quote</span>.
        </div>
        <div className="flex flex-col sm:flex-row gap-4">
          <button
            onClick={() => setShowQR(true)}
            className="inline-flex items-center justify-center px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors duration-200 shadow-sm hover:shadow-md"
          >
            <MessageCircle className="w-5 h-5 mr-2" />
            WeChat Inquiry
          </button>
          <button
            onClick={() => {
              setShowPhone(true);
            }}
            className="inline-flex items-center justify-center px-6 py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition-colors duration-200 shadow-sm hover:shadow-md"
          >
            <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
              <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z" />
            </svg>
            Call Us
          </button>
        </div>
      </div>

      {/* 电话弹窗（与联系页面一致） */}
      <PhoneSelectModal
        isOpen={showPhone}
        onClose={() => setShowPhone(false)}
        phones={phoneList}
        companyName={companyName}
      />

      <WechatQrModal isOpen={showQR} onClose={() => setShowQR(false)} urls={wechatQrUrls} />
    </main>
  );
}
