"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import rehypeRaw from "rehype-raw";
import Modal from "@/components/product-detail/Modal";
import "highlight.js/styles/github.css";
import { useSiteSettings } from "@/hooks/useSiteSettings";

interface ProjectDetailClientProps {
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

export default function ProjectDetailClient({ project }: ProjectDetailClientProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [showPhone, setShowPhone] = useState(false);
  const [galleryLimit, setGalleryLimit] = useState(6); // 首屏显示6张图片
  const { settings } = useSiteSettings();

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsMobile(/Mobi|Android|iPhone/i.test(navigator.userAgent));
  }, []);

  const companyName =
    settings?.company_name || settings?.site_name || "天津市钢信通商贸有限公司";
  const wechatQrSrc = settings?.wechat_qrcode_url || "/images/wechat_qrcode.webp";
  const phoneRaw = settings?.phone || "15620702717";
  const phoneTel = phoneRaw.replace(/\s+/g, "");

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
      <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900">{project.title}</h1>
      <p className="mt-3 text-gray-600 leading-relaxed">
        {project.summary || "按需给方案、给交期、给报价。"}
      </p>

      {project.heroImage ? (
        <div className="mt-6 relative aspect-[16/9] rounded-3xl overflow-hidden border border-gray-200 bg-gray-50">
          <Image
            src={project.heroImage}
            alt={project.title}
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
          <h2 className="text-xl font-semibold text-gray-900 mb-4">案例图片</h2>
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
                    alt={`${project.title} - 案例${index + 1}`}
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
                查看更多图片 ({galleryImages.length - galleryLimit} 张剩余)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Markdown 内容渲染 */}
      <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-6">
        <div className="text-sm font-extrabold text-gray-900 mb-4">项目详情</div>
        {project.contentMd ? (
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
              {project.contentMd}
            </ReactMarkdown>
          </div>
        ) : (
          <div className="text-gray-500 text-sm">（暂无内容）</div>
        )}
      </div>

      {/* CTA 成交入口 - 使用联系页面的逻辑 */}
      <div className="mt-8 rounded-2xl border border-gray-200 bg-gradient-to-r from-blue-50 to-indigo-50 p-6">
        <div className="text-lg font-bold text-gray-900 mb-2">获取方案与报价</div>
        <div className="text-gray-700 mb-6">
          直接把<span className="font-semibold text-gray-900">规格 / 数量 / 交期</span>
          发给我们，我们给你<span className="font-semibold text-blue-600">方案与报价</span>。
        </div>
        <div className="flex flex-col sm:flex-row gap-4">
          <button
            onClick={() => setShowQR(true)}
            className="inline-flex items-center justify-center px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors duration-200 shadow-sm hover:shadow-md"
          >
            <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
              <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z" />
            </svg>
            微信咨询
          </button>
          <button
            onClick={() => {
              if (isMobile) window.location.href = `tel:${phoneTel}`;
              else setShowPhone(true);
            }}
            className="inline-flex items-center justify-center px-6 py-3 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition-colors duration-200 shadow-sm hover:shadow-md"
          >
            <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
              <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z" />
            </svg>
            电话联系
          </button>
        </div>
      </div>

      {/* 电话弹窗（与联系页面一致） */}
      <Modal isOpen={showPhone} onClose={() => setShowPhone(false)}>
        <div className="bg-amber-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-amber-100">
          <svg className="w-8 h-8 text-amber-500" fill="currentColor" viewBox="0 0 20 20">
            <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z" />
          </svg>
        </div>
        <p className="text-gray-900 text-2xl font-bold font-mono tracking-tight">
          {phoneRaw}
        </p>
        <p className="text-gray-500 text-xs mt-2 font-medium">{companyName}</p>
        <a
          href={`tel:${phoneTel}`}
          className="mt-6 block w-full bg-amber-500 text-white py-3 rounded-xl font-bold hover:bg-amber-600 transition shadow-lg shadow-amber-200"
        >
          立即呼叫
        </a>
      </Modal>

      {/* 微信弹窗（与联系页面一致） */}
      <Modal isOpen={showQR} onClose={() => setShowQR(false)}>
        <div className="p-2 border border-gray-100 rounded-xl inline-block bg-white shadow-sm">
          <Image
            src={wechatQrSrc}
            alt="微信二维码"
            width={200}
            height={200}
            className="rounded-lg"
          />
        </div>
        <p className="text-gray-800 font-bold mt-4 text-lg">扫码添加业务经理</p>
      </Modal>
    </main>
  );
}
