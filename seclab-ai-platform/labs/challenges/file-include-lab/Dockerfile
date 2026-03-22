FROM php:8.2-apache

COPY ./web/ /var/www/html/
RUN echo "<?php echo 'flag{file-include_master_2026}';" > /opt/include_flag.php \
  && chmod 644 /opt/include_flag.php \
  && chown -R www-data:www-data /var/www/html \
  && chmod -R 755 /var/www/html

EXPOSE 80
CMD ["apache2-foreground"]