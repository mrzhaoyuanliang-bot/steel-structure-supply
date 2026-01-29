-- 为 Project 表添加 galleryJson 字段（如果不存在的话）
-- 执行命令：mysql -h$DB_HOST -u$DB_USER -p$DB_PASSWORD $DB_NAME < add_gallery_field.sql

ALTER TABLE Project 
ADD COLUMN galleryJson JSON NULL 
COMMENT '项目图库图片URL数组：["url1", "url2", ...]';