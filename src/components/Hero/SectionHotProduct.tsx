'use client'

import React from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import CardProduct from '../Card/CardProduct';
import Arrow from '../Icons/Arrow';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/i18n-navigation';
import Cart from '../Icons/Cart';
import AnimateOnScroll from '../Animated/animated-appear';

interface SectionHotProductProps {
  products: any[];
}

const SectionHotProduct: React.FC<SectionHotProductProps> = ({ products }) => {
  const t = useTranslations();

  return (
    <section className='relative overflow-hidden md:py-[3.5rem] pt-[2.375rem] pb-[3.75rem] xl:pt-[3.75rem] xl:pb-[18.75rem]'>
      <div className="absolute inset-0">
        <Image
          src="/images/home/bg-hot-product.webp"
          alt="background hot product"
          fill
          className="object-cover w-full h-full"
        />
      </div>
      <div className="relative">
        <div className="md:container xl:!max-w-[76rem] md:space-y-6 space-y-8 xl:space-y-8">
          <AnimateOnScroll animate="slideup" delay={300}>
            <h2 className="display-2 max-md:text-[1.75rem] text-center text-primary uppercase">{t('home.section-4.title')}</h2>
          </AnimateOnScroll>
          <div className="relative swiper-hot-product md:mx-5 lg:mx-6 xl:mx-6 2xl:mx-0">
            <Swiper
              modules={[Navigation]}
              spaceBetween={24}
              slidesPerView={3}
              loop={products.length > 1}
              navigation={{
                prevEl: '.swiper-btn-prev',
                nextEl: '.swiper-btn-next',
              }}
              pagination={{
                clickable: true,
              }}
              centeredSlides={true}
              breakpoints={{
                320: {
                  slidesPerView: 1.3,
                  spaceBetween: 8,
                },
                640: {
                  slidesPerView: 2,
                  spaceBetween: 16,
                },
                1024: {
                  slidesPerView: 3,
                  spaceBetween: 16,
                },
                1280: {
                  slidesPerView: 3,
                  spaceBetween: 24,
                },
              }}
              className="!static"
            >
              {products.map((product, index) => (
                <SwiperSlide key={product.id} className="!h-auto flex">
                  <AnimateOnScroll animate="slideup" delay={300} className="h-full w-full">
                    <CardProduct item={product} />
                  </AnimateOnScroll>
                </SwiperSlide>
              ))}

              {/* Ẩn dưới mobile để user tự lướt; từ md+ căn giữa dọc và cách thẻ scale-90 đúng 16px */}
              <button aria-label={t("common.previous") || "Trước"} className="swiper-btn-prev absolute md:-left-9 lg:-left-11 xl:-left-[46px] 2xl:-left-[50px] top-1/2 -translate-y-1/2 z-10 md:size-10 lg:size-11 xl:size-12 2xl:size-[52px] rounded-full bg-white shadow-lg hidden md:flex items-center justify-center text-gray-900 border border-gray-100 transition-all duration-300 lg:hover:bg-primary lg:hover:text-yellow disabled:opacity-0 disabled:pointer-events-none cursor-pointer">
                <div>
                  <Arrow />
                </div>
              </button>
              <button aria-label={t("common.next") || "Tiếp theo"} className="swiper-btn-next absolute md:-right-9 lg:-right-11 xl:-right-[46px] 2xl:-right-[50px] top-1/2 -translate-y-1/2 z-10 md:size-10 lg:size-11 xl:size-12 2xl:size-[52px] rounded-full bg-white shadow-lg hidden md:flex items-center justify-center text-gray-900 border border-gray-100 transition-all duration-300 lg:hover:bg-primary lg:hover:text-yellow disabled:opacity-0 disabled:pointer-events-none cursor-pointer">
                <div className="-rotate-180">
                  <Arrow />
                </div>
              </button>
            </Swiper>
          </div>
          <div className="flex justify-center">
            <Link href="/product" className="btn btn-primary gap-2 max-md:!px-[4.5rem]">
              <Cart />
              <span>{t('button.order-now')}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};

export default SectionHotProduct;
