"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { productFormSchema, type ProductFormValues } from "@/lib/validations/product";
import { createProduct, updateProduct } from "@/app/actions/product-actions";
import { cn } from "@/lib/utils";
import { Upload, Image as ImageIcon, X } from "lucide-react";
import { toast } from "sonner";

interface Product {
  id: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  price: { toString(): string };
  cost: { toString(): string } | null;
  stock: number;
  category: string | null;
  imageUrl: string | null;
  lowStockThreshold: number;
  active: boolean;
}

interface ProductFormProps {
  product?: Product;
}

export function ProductForm({ product }: ProductFormProps) {
  const t = useTranslations("products");
  const isEdit = !!product;
  const [uploadLoading, setUploadLoading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(product?.imageUrl ?? null);

  const {
    register: registerField,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } = useForm<ProductFormValues, any, any>({
    resolver: zodResolver(productFormSchema) as any,
    defaultValues: product
      ? {
          name: product.name,
          sku: product.sku ?? "",
          barcode: product.barcode ?? "",
          price: parseFloat(product.price.toString()),
          cost: product.cost ? parseFloat(product.cost.toString()) : undefined,
          stock: product.stock,
          category: product.category ?? "",
          lowStockThreshold: product.lowStockThreshold,
          imageUrl: product.imageUrl ?? "",
          active: product.active,
        }
      : { stock: 0, lowStockThreshold: 5, imageUrl: "", active: true },
  });

  async function onSubmit(values: ProductFormValues) {
    const formData = new FormData();
    Object.entries(values as Record<string, unknown>).forEach(([k, v]) => {
      if (v !== undefined && v !== null) formData.append(k, String(v));
    });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let res: { error?: any } | undefined;

    if (isEdit) {
      res = await updateProduct(product!.id, formData);
    } else {
      res = await createProduct(formData);
    }

    if (res?.error) {
      const fieldErrors = res.error.fieldErrors || {};
      const formErrors: string[] = res.error.formErrors || [];

      Object.keys(fieldErrors).forEach((key) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setError(key as any, { type: "server", message: fieldErrors[key][0] });
        toast.error(fieldErrors[key][0]);
      });

      if (Object.keys(fieldErrors).length === 0) {
        toast.error(formErrors[0] ?? t("save_failed"));
      }
      return;
    }

    toast.success(isEdit ? t("updated_success") : t("created_success"));
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        setValue("imageUrl", data.url, { shouldValidate: true, shouldDirty: true });
        clearErrors("imageUrl");
        setPreviewUrl(data.url);
      } else {
        toast.error(data.error ?? t("upload_failed"));
      }
    } catch {
      toast.error(t("upload_failed"));
    } finally {
      setUploadLoading(false);
    }
  }

  function handleRemoveImage() {
    setValue("imageUrl", "", { shouldValidate: true, shouldDirty: true });
    clearErrors("imageUrl");
    setPreviewUrl(null);
  }

  function field(label: string, name: keyof ProductFormValues, props?: React.InputHTMLAttributes<HTMLInputElement>) {
    return (
      <div className="space-y-1.5">
        <label className="text-sm font-medium">{label}</label>
        <input
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          {...registerField(name as any)}
          {...props}
          className={cn(
            "border-input bg-background ring-offset-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-10 w-full rounded-md border px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
            errors[name] && "border-destructive"
          )}
        />
        {errors[name] && (
          <p className="text-xs text-destructive">{String(errors[name]?.message)}</p>
        )}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <form onSubmit={handleSubmit(onSubmit as any)} className="space-y-4">
      {field(t("name_required"), "name", { placeholder: t("name_placeholder") })}

      <div className="grid grid-cols-2 gap-4">
        {field(t("sku"), "sku", { placeholder: "CAFE-001" })}
        {field(t("barcode"), "barcode", { placeholder: "4006381333931" })}
      </div>

      <div className="grid grid-cols-2 gap-4">
        {field(t("price_required"), "price", { type: "number", step: "0.01", min: "0", placeholder: "0.00" })}
        {field(t("cost"), "cost", { type: "number", step: "0.01", min: "0", placeholder: "0.00" })}
      </div>

      <div className="grid grid-cols-2 gap-4">
        {field(t("stock"), "stock", { type: "number", min: "0", step: "1" })}
        {field(t("low_stock_alert"), "lowStockThreshold", { type: "number", min: "0", step: "1" })}
      </div>

      {field(t("category"), "category", { placeholder: t("category_placeholder") })}

      {/* Image upload */}
      <div className="space-y-2">
        <label className="text-sm font-medium">{t("product_image")}</label>
        <div className="flex items-center gap-3">
          {previewUrl ? (
            <div className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt={t("product_image")}
                className="h-16 w-16 rounded-md border object-cover"
              />
              <button
                type="button"
                onClick={handleRemoveImage}
                title={t("remove_image")}
                aria-label={t("remove_image")}
                className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm hover:text-destructive"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md border bg-muted">
              <ImageIcon className="h-6 w-6 text-muted-foreground" />
            </div>
          )}
          <div className="flex-1 space-y-1">
            <label
              htmlFor="image-upload"
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent transition-colors",
                uploadLoading && "pointer-events-none opacity-50"
              )}
            >
              <Upload className="h-4 w-4" />
              {uploadLoading ? t("uploading") : t("upload_image")}
              <input
                id="image-upload"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={handleImageUpload}
              />
            </label>
            <p className="text-xs text-muted-foreground">{t("image_formats")}</p>
          </div>
        </div>
        {/* Hidden field for imageUrl */}
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <input type="hidden" {...registerField("imageUrl" as any)} />
        {errors.imageUrl && (
          <p className="text-xs text-destructive">{String(errors.imageUrl.message)}</p>
        )}
      </div>

      <div className="flex items-center gap-2">
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <input type="checkbox" id="active" {...registerField("active" as any)} className="h-4 w-4" />
        <label htmlFor="active" className="text-sm font-medium">{t("active_visible")}</label>
      </div>

      <div className="flex gap-3 pt-2">
        <button
          type="submit"
          disabled={isSubmitting || uploadLoading}
          className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex h-10 items-center rounded-md px-6 text-sm font-medium transition-colors disabled:opacity-50"
        >
          {isSubmitting ? t("saving") : isEdit ? t("update_product") : t("add")}
        </button>
      </div>
    </form>
  );
}
