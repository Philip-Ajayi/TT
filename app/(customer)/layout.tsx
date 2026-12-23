// app/(customer)/layout.tsx
'use client';

import React from "react";
import Navbar from "@/components/customer/navbar";
import { CartProvider } from "@/context/cart-context";

export default function CustomerShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <CartProvider>
      <div className="relative min-h-screen flex flex-col w-full selection:bg-gold-metallic/30">
        {/* Universal Sticky Glass Header */}
        <Navbar />
        
        {/* Added pt-20 to clear the fixed 80px top navbar */}
        <main className="flex-1 w-full flex flex-col pt-20">
          {children}
        </main>
      </div>
    </CartProvider>
  );
}
