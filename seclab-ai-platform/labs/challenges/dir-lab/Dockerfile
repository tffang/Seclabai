FROM php:8.2-apache

COPY ./web/ /var/www/html/
RUN mkdir -p /var/www/secret \
  && echo 'flag{dir_traversal_master_2026}' > /var/www/secret/flag.txt \
  && chown -R www-data:www-data /var/www/html /var/www/secret \
  && chmod -R 755 /var/www/html

EXPOSE 80
CMD ["apache2-foreground"]
