// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module helper */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {ElementType} from 'react'

import type {
    DefaultProperties as DefaultBaseProperties, Properties as BaseProperties
} from '../../type'

import type {Props} from '../TextInput/type'

import type {
    DefaultProperties as DefaultProperties,
    ModelState as ModelState,
    Value,
    Properties
} from './type'

import {NOOP} from 'clientnode'
import {blobToBase64String} from 'blob-util'
import {useMemorizedValue} from 'react-generic-tools'

import {
    determineValidationState as determineBaseValidationState,
    hashRegularExpression,
    usePropertiesChangedIndicator as useBasePropertiesChangedIndicator
} from '../../helper'

/*
"namedExport" version of css-loader:

import {
    fileInputClassName,
    fileInputDownloadClassName,
    fileInputIframeWrapperPaddingClassName,
    fileInputNativeClassName,
    fileInputTextRepresentationClassName
} from './style.module.css'
*/
import cssClassNames from './style.module.css'
import {RepresentationType as RepresentationType} from './type'
// endregion
// region constants
export const CSS_CLASS_NAMES = cssClassNames
/*
    NOTE: Caused by a bug transpiling regular expression which ignores needed
    escape sequences for "/" when using the nativ regular expression type.
*/
export const IMAGE_CONTENT_TYPE_REGULAR_EXPRESSION = new RegExp(
    '^image\\/(?:p?jpe?g|png|svg(?:\\+xml)?|vnd\\.microsoft\\.icon|gif|tiff|' +
    'webp|vnd\\.wap\\.wbmp|x-(?:icon|jng|ms-bmp))$',
    'i'
)
export const TEXT_CONTENT_TYPE_REGULAR_EXPRESSION = new RegExp(
    '^' +
    '(?:application\\/(?:json|xml))|' +
    '(?:text\\/(?:' + (
        'plain|x-ndpb[wy]html|javascript|x?html?|xml|(?:(?:x-)?(?:' + (
            'csv|python-script'
        ) + '))'
    ) + '))' +
    '$',
    'i'
)
export const EMBEDABLE_TEXT_CONTENT_TYPE_REGULAR_EXPRESSION =
    // Plain version:
    /^text\/plain$/i
    // Rendered version:
    // /^(application\/xml)|(text\/(plain|x?html?|xml))$/i
export const VIDEO_CONTENT_TYPE_REGULAR_EXPRESSION = new RegExp(
    '^video\\/(?:(?:x-)?(?:x-)?webm|3gpp|mp2t|mp4|mpeg|quicktime|(?:x-)?flv' +
    '|(?:x-)?m4v|(?:x-)mng|x-ms-as|x-ms-wmv|x-msvideo)' +
    '|(?:application\\/(?:x-)?shockwave-flash)$',
    'i'
)
// endregion
// region functions
/**
 * Generates properties for nested text input to edit file name.
 * @param prototype - Base properties to extend from.
 * @param properties - Actual properties to derive from.
 * @param properties.name - Name of filename input field.
 * @param properties.value - Current edited file value.
 * @returns Input properties.
 */
export const preserveStaticFileBaseNameInputGenerator = <
    Type extends Value = Value, MediaTag extends ElementType = 'div'
>(
        prototype: Props<string>, {name, value}: Properties<Type, MediaTag>
    ): Props<string> => ({
        ...prototype,
        disabled: true,
        value:
        name +
        (value?.name?.includes('.') ?
            value.name.substring(value.name.lastIndexOf('.'))
                .toLowerCase() :
            ''
        )
    })
/**
 * Determines files content type for given file input properties.
 * @param properties - File input properties to analyze.
 * @returns The determined content type.
 */
export const determineContentType = <Type extends Value = Value>(
    properties: Properties<Type>
): null | string => {
    if (properties.value) {
        if ((properties.value.blob as Blob | null)?.type)
            return (properties.value.blob as Blob).type

        if (properties.value.url?.startsWith('data:')) {
            const contentTypeMatch =
                properties.value.url.match(/^data:([^/]+\/[^;]+).*$/)
            if (contentTypeMatch)
                return contentTypeMatch[1]
        }
    }

    return null
}
/**
 * Determines which type of file we have to present.
 * @param contentType - File type to derive representation type from.
 * @returns Representative string for given content type.
 */
export const determineRepresentationType = (
    contentType: string
): RepresentationType => {
    contentType = contentType.replace(/; *charset=.+$/, '')

    if (TEXT_CONTENT_TYPE_REGULAR_EXPRESSION.test(contentType))
        return RepresentationType.TEXT

    if (EMBEDABLE_TEXT_CONTENT_TYPE_REGULAR_EXPRESSION.test(
        contentType
    ))
        return RepresentationType.EMBEDABLE_TEXT

    if (IMAGE_CONTENT_TYPE_REGULAR_EXPRESSION.test(contentType))
        return RepresentationType.IMAGE

    if (VIDEO_CONTENT_TYPE_REGULAR_EXPRESSION.test(contentType))
        return RepresentationType.VIDEO

    return RepresentationType.BINARY
}
/**
 * Derives validation state from provided properties and state.
 * @param properties - Current component properties.
 * @param invalidName - Determines if edited file name is invalid or not.
 * @param currentState - Current component state.
 * @returns Boolean indicating Whether component is in an aggregated valid or
 * invalid state.
 */
export const determineValidationState = <
    Type extends Value = Value,
    P extends DefaultProperties<Type> = DefaultProperties<Type>
>(properties: P, invalidName: boolean, currentState: ModelState): boolean => {
    /**
     * Checks whether the file exceeds the configured maximum size.
     * @returns A boolean indicating whether the maximum size is violated.
     */
    const invalidMaximumSize = (): boolean => (
        typeof properties.model.maximumSize === 'number' &&
        properties.model.maximumSize <
        ((properties.model.value?.blob as Blob | null)?.size || 0)
    )
    /**
     * Checks whether the file falls below the configured minimum size.
     * @returns A boolean indicating whether the minimum size is violated.
     */
    const invalidMinimumSize = (): boolean => (
        typeof properties.model.minimumSize === 'number' &&
        properties.model.minimumSize >
        ((properties.model.value?.blob as Blob | null)?.size || 0)
    )
    /**
     * Checks whether the file's content type does not match one of the
     * configured content type patterns.
     * @returns A boolean indicating whether the content type pattern is
     * violated.
     */
    const invalidContentTypePattern = (): boolean => (
        Boolean(properties.model.contentTypePattern) &&
        typeof (properties.model.value?.blob as Blob | null)?.type ===
            'string' &&
        ([] as Array<RegExp | string>)
            .concat(properties.model.contentTypePattern ?? [])
            .some((expression: RegExp | string): boolean =>
                typeof expression === 'string' &&
                !(new RegExp(expression))
                    .test((properties.model.value?.blob as Blob).type) ||
                typeof expression === 'object' &&
                !expression.test(
                    (properties.model.value?.blob as Blob).type
                )
            )
    )
    /**
     * Checks whether the file's content type matches one of the configured
     * inverted content type patterns.
     * @returns A boolean indicating whether the inverted content type pattern
     * is violated.
     */
    const invalidInvertedContentTypePattern = (): boolean => (
        Boolean(
            properties.model.invertedContentTypePattern
        ) &&
        typeof (properties.model.value?.blob as Blob | undefined)?.type ===
            'string' &&
        ([] as Array<RegExp | string>)
            .concat(properties.model.invertedContentTypePattern ?? [])
            .some((expression: RegExp | string): boolean =>
                typeof expression === 'string' &&
                (new RegExp(expression))
                    .test((properties.model.value?.blob as Blob).type) ||
                typeof expression === 'object' &&
                expression.test((properties.model.value?.blob as Blob).type)
            )
    )

    return determineBaseValidationState<Type>(
        properties as DefaultBaseProperties<Type>,
        currentState,
        {
            invalidMaximumSize,
            invalidMinimumSize,
            invalidName: (): boolean => invalidName,
            invalidContentTypePattern,
            invalidInvertedContentTypePattern
        }
    )
}
/// region data transformer
/**
 * Derive base46 string from given file value.
 * @param value - File to derive string from.
 * @returns A promise holding base64 string.
 */
export const deriveBase64String = <Type extends Value = Value>(
    value: Type
): Promise<string> =>
        value.blob ?
            blobToBase64String(value.blob as Blob) :
            value.source ?
                Promise.resolve(Buffer.from(value.source).toString('base64')) :
                Promise.reject(
                    new Error('Base 64 string could not be determined.')
                )

/**
 * Read text from given binary data with given encoding.
 * @param blob - Binary data object.
 * @param encoding - Encoding for reading file correctly.
 * @param registerAbortController - Callback to register an abort controller.
 * @returns A promise holding parsed text as string.
 */
export const readBinaryDataIntoText = (
    blob: Blob,
    encoding = 'utf-8',
    registerAbortController: (callback: () => void) => void = NOOP
): Promise<string> =>
    new Promise<string>((
        resolve: (value: string) => void, reject: (reason: Error) => void
    ) => {
        const fileReader = new FileReader()

        registerAbortController(fileReader.abort.bind(fileReader))

        fileReader.onload = (event: Event) => {
            let content: string =
                (event.target as unknown as {result: string}).result
            // Remove preceding BOM.
            if (
                content.length &&
                encoding.endsWith('-sig') &&
                content.charCodeAt(0) === 0xFEFF
            )
                content = content.slice(1)
            // Normalize line endings to unix format.
            content = content.replace(/\r\n/g, '\n')
            resolve(content)
        }

        fileReader.onabort = () => {
            reject(new Error('abort'))
        }
        fileReader.onerror = () => {
            reject(new Error())
        }

        fileReader.readAsText(
            blob,
            encoding.endsWith('-sig') ?
                encoding.substring(0, encoding.length - '-sig'.length) :
                encoding
        )
    })
/// endregion
/**
 * Creates an indicator object which changes its identity whenever a file input
 * specific or base property changes.
 * @param properties - Component properties to observe.
 * @returns Memorized object identity changing on property changes.
 */
export const usePropertiesChangedIndicator = <Type extends Value = Value>(
    properties: Properties<Type>
) =>
        useMemorizedValue(
            {},

            useBasePropertiesChangedIndicator<Type>(
            properties as unknown as BaseProperties<Type>
            ),

            JSON.stringify(properties.model.fileName),
            properties.model.fileName.pattern instanceof RegExp ?
                hashRegularExpression(properties.model.fileName.pattern) :
                properties.model.fileName.pattern,
            properties.model.fileName.invertedPattern instanceof RegExp ?
                hashRegularExpression(
                    properties.model.fileName.invertedPattern
                ) :
                properties.model.fileName.invertedPattern,

            properties.children,

            properties.contentTypePattern instanceof RegExp ?
                hashRegularExpression(properties.contentTypePattern) :
                properties.contentTypePattern,
            properties.invertedContentTypePattern instanceof RegExp ?
                hashRegularExpression(properties.invertedContentTypePattern) :
                properties.invertedContentTypePattern,

            properties.deleteButton,
            properties.downloadButton,
            properties.editButton,
            properties.newButton,

            properties.generateFileNameInputProperties
        )
// endregion
