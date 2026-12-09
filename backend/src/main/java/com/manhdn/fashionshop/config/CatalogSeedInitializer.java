package com.manhdn.fashionshop.config;

import com.manhdn.fashionshop.service.CatalogSeedService;
import java.io.UncheckedIOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

/**
 * Lúc khởi động, nạp danh mục sản phẩm mẫu (mặc định dữ liệu H&M, từ 04/12/2026) nếu cửa hàng chưa
 * có sản phẩm nào (đã có thì chỉ gắn ảnh thật cho sản phẩm mẫu chưa có ảnh), để máy dev, Docker
 * Compose và máy chủ dùng thử đều có sẵn hàng mà không phải nhập tay. Tắt bằng {@code
 * CATALOG_SEED_ENABLED=false}; đổi tệp bằng {@code CATALOG_SEED_LOCATION} (vd {@code
 * classpath:seed/tiki-catalog.json} để quay về bộ Tiki); test tắt sẵn trong cấu hình riêng.
 */
@Component
public class CatalogSeedInitializer implements ApplicationRunner {

  private static final Logger log = LoggerFactory.getLogger(CatalogSeedInitializer.class);

  private final CatalogSeedService catalogSeedService;
  private final boolean enabled;
  private final Resource location;

  /** Nhận service nạp dữ liệu, cờ bật tắt và vị trí file JSON từ cấu hình. */
  public CatalogSeedInitializer(
      CatalogSeedService catalogSeedService,
      @Value("${app.catalog-seed.enabled:true}") boolean enabled,
      @Value("${app.catalog-seed.location:classpath:seed/tiki-catalog.json}") Resource location) {
    this.catalogSeedService = catalogSeedService;
    this.enabled = enabled;
    this.location = location;
  }

  @Override
  public void run(ApplicationArguments args) {
    if (!enabled) {
      return;
    }
    int count = catalogSeedService.seedIfEmpty(location);
    if (count > 0) {
      log.info("Đã nạp {} sản phẩm mẫu từ {}", count, location.getDescription());
      return;
    }
    try {
      int attached = catalogSeedService.attachMissingImages(location);
      if (attached > 0) {
        log.info("Đã gắn ảnh thật cho {} sản phẩm mẫu từ {}", attached, location.getDescription());
      }
    } catch (UncheckedIOException ex) {
      // Cửa hàng đã có hàng: thiếu file mẫu chỉ làm thiếu ảnh, không chặn khởi động.
      log.warn("Không gắn được ảnh cho sản phẩm mẫu: {}", ex.getMessage());
    }
  }
}
