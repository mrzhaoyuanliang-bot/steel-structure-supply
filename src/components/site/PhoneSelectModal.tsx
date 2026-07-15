"use client";

import { Phone } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import WheelPicker from "@/components/common/WheelPicker";
import Modal from "@/components/product-detail/Modal";
import { formatPhoneDisplay } from "@/hooks/useSiteSettings";

export default function PhoneSelectModal({
  isOpen,
  onClose,
  phones,
  companyName,
}: {
  isOpen: boolean;
  onClose: () => void;
  phones: string[];
  companyName: string;
}) {
  const options = useMemo(() => phones.filter(Boolean), [phones]);
  const [selectedPhone, setSelectedPhone] = useState(options[0] || "");

  useEffect(() => {
    if (!isOpen) return;
    setSelectedPhone(options[0] || "");
  }, [isOpen, options]);

  if (options.length === 0) return null;

  const phoneTel = selectedPhone.replace(/\s+/g, "");

  return (
    <Modal isOpen={isOpen} onClose={onClose} className="max-w-sm">
      <div className="bg-amber-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 border-4 border-amber-100">
        <Phone size={32} className="text-amber-500" />
      </div>
      <p className="text-gray-900 text-lg font-bold">Select Contact Number</p>
      <p className="text-gray-500 text-xs mt-2 font-medium">{companyName}</p>

      <div className="mt-5 rounded-2xl border border-amber-100 bg-white px-3 py-2">
        <WheelPicker
          items={options}
          value={selectedPhone}
          onChange={setSelectedPhone}
          itemHeight={52}
          visibleItemCount={5}
        />
      </div>

      <p className="mt-4 text-2xl font-bold font-mono tracking-tight text-gray-900">
        {formatPhoneDisplay(selectedPhone)}
      </p>
      <a
        href={`tel:${phoneTel}`}
        className="mt-6 block w-full bg-amber-500 text-white py-3 rounded-xl font-bold hover:bg-amber-600 transition shadow-lg shadow-amber-200"
      >
        Call Now
      </a>
    </Modal>
  );
}
